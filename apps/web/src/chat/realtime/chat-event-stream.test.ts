import { beforeEach, expect, setSystemTime, spyOn, test } from "bun:test";
import {
  CHAT_EVENT_PAGE,
  type ChatEventPage,
} from "@avazal/schema/chat/api/events";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import type { Member, StoredChatEvent } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { ChatChangedFrame } from "@avazal/schema/chat/live-events";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { EMPTY_RICH_TEXT } from "@avazal/schema/chat/messages/rich-text";
import {
  QueryClient,
  type QueryKey,
  QueryObserver,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { chatKeys } from "@/chat/data/chat-keys";
import { messagesQuery } from "@/chat/data/chat-queries";
import { IDLE_WINDOW, OLDER_PAGE } from "@/chat/messages/message-window";
import {
  connectChatEvents,
  READS_GAP_MS,
} from "@/chat/realtime/chat-event-stream";
import {
  forgetResumes,
  resumeRestored,
  savedResumes,
} from "@/data/device-cache/resume-points";
import type { EventStreamSource } from "@/lib/network/event-stream";

const workspaceId = ChatWorkspaceId.make("chws_a");
const conversationId = ConversationId.make("chcv_c");
const OPEN = 1;
const CLOSED = 2;

type FakeSource = Omit<EventStreamSource, "readyState"> & {
  listeners: Map<string, (event: MessageEvent) => void>;
  readyState: number;
};

const fakeSource = (): FakeSource => {
  const source: FakeSource = {
    readyState: 0,
    listeners: new Map(),
    addEventListener: (type, listener) => {
      source.listeners.set(type, listener);
    },
    onopen: null,
    onmessage: null,
    onerror: null,
    close: () => {
      source.readyState = CLOSED;
    },
  };
  return source;
};

const message = (data: string) => ({ data }) as MessageEvent;

const chatMessage = (id: string, sentAt: string): ChatMessage => ({
  conversationId,
  id: ExternalId.make(id),
  sentAt: new Date(sentAt),
  author: { _tag: "Member", memberId: ExternalId.make("U0MAYA") },
  kind: "message",
  system: null,
  content: { blocks: [] },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

const frame = (frameWorkspace: ChatWorkspaceId, arrived: ChatMessage) =>
  message(
    JSON.stringify(
      Schema.encodeSync(ChatChangedFrame)({
        workspaceId: frameWorkspace,
        seq: 7,
        events: [
          {
            seq: 7,
            conversationId,
            event: {
              _tag: "message.upserted",
              conversationId,
              messageId: arrived.id,
            },
            createdAt: arrived.sentAt,
          },
        ],
        arrived: [{ conversationId, messages: [arrived], members: [] }],
      })
    )
  );

const page = (messages: readonly ChatMessage[]) =>
  ({
    messages,
    members: [],
    readCursor: null,
    hasOlder: false,
    hasNewer: false,
    backfilling: false,
  }) as unknown as MessagePage;

let invalidated: QueryKey[];
let queryClient: QueryClient;
let listed: number[];
let profiled: ExternalId[];
let stored: { events: readonly StoredChatEvent[]; through: number };
beforeEach(() => {
  forgetResumes();
  setSystemTime();
  invalidated = [];
  listed = [];
  profiled = [];
  stored = { events: [], through: 7 };
  queryClient = new QueryClient();
  spyOn(queryClient, "invalidateQueries").mockImplementation((filters) => {
    invalidated.push(filters?.queryKey ?? []);
    return Promise.resolve();
  });
});

const connect = (listEvents = () => Promise.resolve(stored)) => {
  const sources: FakeSource[] = [];
  let reconnect: (() => void) | undefined;
  const close = connectChatEvents({
    clock: {
      now: () => Date.now(),
      random: () => 0,
      setTimer: (run) => {
        reconnect = run;
        return run;
      },
      clearTimer: () => {
        reconnect = undefined;
      },
    },
    create: () => {
      const source = fakeSource();
      sources.push(source);
      return source;
    },
    fetchProfile: (memberId) => {
      profiled.push(memberId);
      return Promise.resolve({
        member: { ...maya, externalId: memberId, name: "Maya Renamed" },
        presence: null,
      });
    },
    listEvents: (after) => {
      listed.push(after);
      return listEvents();
    },
    queryClient,
    workspaceId,
  });
  return {
    close,
    reconnect: () => {
      const run = reconnect;
      reconnect = undefined;
      if (run === undefined) {
        throw new Error("Expected a scheduled reconnect");
      }
      run();
    },
    source: () => sources.at(-1) as FakeSource,
  };
};

const maya = {
  workspaceId,
  externalId: ExternalId.make("U0MAYA"),
  name: "Maya",
} as Member;

const changed = (...events: readonly StoredChatEvent["event"][]) =>
  message(
    JSON.stringify(
      Schema.encodeSync(ChatChangedFrame)({
        workspaceId,
        seq: 8,
        events: events.map((event, index) => ({
          seq: 8 + index,
          conversationId: null,
          event,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        })),
        arrived: [],
      })
    )
  );

test("a member change patches cached pages in place instead of refetching the workspace", async () => {
  const key = chatKeys.messages(workspaceId, conversationId);
  queryClient.setQueryData(key, { ...page([]), members: [maya] });
  const { close, source } = connect();
  source().onmessage?.(
    changed(
      { _tag: "member.changed", memberId: maya.externalId },
      { _tag: "member.changed", memberId: maya.externalId },
      { _tag: "member.changed", memberId: ExternalId.make("U0UNSEEN") }
    )
  );
  await Bun.sleep(0);
  expect(profiled).toEqual([maya.externalId]);
  expect(
    queryClient.getQueryData<MessagePage>(key)?.members.map(({ name }) => name)
  ).toEqual(["Maya Renamed"]);
  expect(invalidated).not.toContainEqual(chatKeys.workspace(workspaceId));
  close();
});

const names = (members: readonly Member[] | undefined) =>
  members?.map(({ name }) => name);

test("a member change patches the directory, groups and rosters without refetching them", async () => {
  const people = chatKeys.directory(workspaceId, "people");
  const groups = chatKeys.directory(workspaceId, "usergroups");
  const roster = chatKeys.conversationMembers(workspaceId, conversationId);
  queryClient.setQueryData(people, [maya]);
  queryClient.setQueryData(groups, { usergroups: [], members: [maya] });
  queryClient.setQueryData(roster, { members: [maya] });
  const { close, source } = connect();
  source().onmessage?.(
    changed({ _tag: "member.changed", memberId: maya.externalId })
  );
  await Bun.sleep(0);
  expect(profiled).toEqual([maya.externalId]);
  expect(names(queryClient.getQueryData(people))).toEqual(["Maya Renamed"]);
  for (const key of [groups, roster]) {
    expect(
      names(queryClient.getQueryData<{ members: Member[] }>(key)?.members)
    ).toEqual(["Maya Renamed"]);
  }
  expect(invalidated).toEqual([chatKeys.profile(workspaceId, maya.externalId)]);
  close();
});

test("a member missing from the full directory refetches only the people list", () => {
  queryClient.setQueryData(chatKeys.directory(workspaceId, "people"), [maya]);
  const { close, source } = connect();
  const joined = ExternalId.make("U0JOINED");
  source().onmessage?.(changed({ _tag: "member.changed", memberId: joined }));
  expect(invalidated).toEqual([
    chatKeys.profile(workspaceId, joined),
    chatKeys.directory(workspaceId, "people"),
  ]);
  expect(profiled).toEqual([]);
  close();
});

test("a bulk member change refetches the member lists once instead of every profile", () => {
  queryClient.setQueryData(chatKeys.directory(workspaceId, "people"), [maya]);
  const { close, source } = connect();
  source().onmessage?.(
    changed(
      ...Array.from({ length: 21 }, (_, index) => ({
        _tag: "member.changed" as const,
        memberId:
          index === 0 ? maya.externalId : ExternalId.make(`U0BULK${index}`),
      }))
    )
  );
  expect(profiled).toEqual([]);
  expect(invalidated).toContainEqual(chatKeys.directory(workspaceId));
  expect(invalidated).toContainEqual(chatKeys.conversationMembers(workspaceId));
  close();
});

test("a file change refetches only the pages that show the file", () => {
  const fileId = ExternalId.make("F0SHOWN");
  const shown = chatKeys.messages(workspaceId, conversationId);
  const other = chatKeys.messages(workspaceId, ConversationId.make("chcv_d"));
  queryClient.setQueryData(
    shown,
    page([
      {
        ...chatMessage("1.0", "2026-01-01T00:00:00.000Z"),
        files: [{ id: fileId }],
      } as unknown as ChatMessage,
    ])
  );
  queryClient.setQueryData(
    other,
    page([chatMessage("2.0", "2026-01-01T00:00:00.000Z")])
  );
  const { close, source } = connect();
  source().onmessage?.(changed({ _tag: "file.changed", fileId }));
  expect(invalidated).toContainEqual(shown);
  expect(invalidated).not.toContainEqual(other);
  expect(invalidated).not.toContainEqual(chatKeys.workspace(workspaceId));
  close();
});

test("a pushed message paints into the open conversation without a refetch", () => {
  const key = chatKeys.messages(workspaceId, conversationId);
  const earlier = chatMessage("1.0", "2026-01-01T00:00:00.000Z");
  queryClient.setQueryData(key, page([earlier]));
  const { close, source } = connect();
  const arrived = chatMessage("2.0", "2026-01-01T00:00:05.000Z");
  source().onmessage?.(frame(ChatWorkspaceId.make("chws_other"), arrived));
  expect(queryClient.getQueryData<MessagePage>(key)?.messages).toHaveLength(1);
  source().onmessage?.(frame(workspaceId, arrived));
  expect(
    queryClient
      .getQueryData<MessagePage>(key)
      ?.messages.map((shown) => shown.id)
  ).toEqual([ExternalId.make("1.0"), ExternalId.make("2.0")]);
  expect(invalidated).toEqual([
    chatKeys.sidebar(workspaceId),
    chatKeys.activity(workspaceId),
    chatKeys.assistant,
    chatKeys.sent(workspaceId),
  ]);
  close();
});

const history = (length: number) =>
  Array.from({ length }, (_, index) =>
    chatMessage(
      `${index + 1}.0`,
      new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString()
    )
  );

test("arrivals trim a window nobody is reading and leave older pages alone", () => {
  const live = chatKeys.messages(workspaceId, conversationId);
  const older = chatKeys.olderPage(
    workspaceId,
    conversationId,
    ExternalId.make("1.0")
  );
  const long = history(IDLE_WINDOW + OLDER_PAGE);
  queryClient.setQueryData(live, page(long));
  queryClient.setQueryData(older, page(long));
  const { close, source } = connect();
  source().onmessage?.(
    frame(workspaceId, chatMessage("9999.0", "2026-02-01T00:00:00.000Z"))
  );
  expect(queryClient.getQueryData<MessagePage>(live)?.messages).toHaveLength(
    IDLE_WINDOW
  );
  expect(queryClient.getQueryData<MessagePage>(older)?.messages).toBe(long);
  close();
});

test("arrivals keep the whole window of a conversation on screen", () => {
  const live = chatKeys.messages(workspaceId, conversationId);
  queryClient.setQueryData(live, page(history(IDLE_WINDOW + OLDER_PAGE)));
  const stop = new QueryObserver(queryClient, {
    queryKey: live,
    enabled: false,
  }).subscribe(() => undefined);
  const { close, source } = connect();
  source().onmessage?.(
    frame(workspaceId, chatMessage("9999.0", "2026-02-01T00:00:00.000Z"))
  );
  expect(queryClient.getQueryData<MessagePage>(live)?.messages).toHaveLength(
    IDLE_WINDOW + OLDER_PAGE + 1
  );
  stop();
  close();
});

test("a deleted message is cleared from cached pages the moment the event lands", () => {
  const key = chatKeys.messages(workspaceId, conversationId);
  const doomed = {
    ...chatMessage("1.0", "2026-01-01T00:00:00.000Z"),
    content: { blocks: [{ _tag: "text", text: "secret" }] },
  } as unknown as ChatMessage;
  queryClient.setQueryData(key, page([doomed]));
  const { close, source } = connect();
  const deletedAt = new Date("2026-01-01T00:01:00.000Z");
  source().onmessage?.(
    message(
      JSON.stringify(
        Schema.encodeSync(ChatChangedFrame)({
          workspaceId,
          seq: 8,
          events: [
            {
              seq: 8,
              conversationId,
              event: {
                _tag: "message.deleted",
                conversationId,
                messageId: doomed.id,
              },
              createdAt: deletedAt,
            },
          ],
          arrived: [],
        })
      )
    )
  );
  const [shown] = queryClient.getQueryData<MessagePage>(key)?.messages ?? [];
  expect([shown?.content, shown?.deletedAt]).toEqual([
    EMPTY_RICH_TEXT,
    deletedAt,
  ]);
  close();
});

const threadChanged = (seq: number): StoredChatEvent => ({
  seq,
  conversationId,
  event: {
    _tag: "thread.changed",
    conversationId,
    rootId: ExternalId.make("1.0"),
  },
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
});

const reopen = async (source: FakeSource) => {
  source.onopen?.(new Event("open"));
  await Bun.sleep(0);
};

test("a reopened stream catches up from its last event instead of refetching the workspace", async () => {
  const { close, source } = connect();
  await reopen(source());
  expect(listed).toEqual([Number.MAX_SAFE_INTEGER]);
  stored = { events: [threadChanged(8)], through: 9 };
  await reopen(source());
  expect(listed.at(-1)).toBe(7);
  expect(invalidated).not.toContainEqual(chatKeys.workspace(workspaceId));
  expect(invalidated).toContainEqual(
    chatKeys.replies(workspaceId, conversationId, ExternalId.make("1.0"))
  );
  stored = { events: [], through: 9 };
  source().listeners.get("resync")?.(message("{}"));
  await Bun.sleep(0);
  expect(listed.at(-1)).toBe(9);
  close();
});

const threadFrame = (seq: number) =>
  message(
    JSON.stringify(
      Schema.encodeSync(ChatChangedFrame)({
        workspaceId,
        seq,
        events: [threadChanged(seq)],
        arrived: [],
      })
    )
  );

const reads = [chatKeys.sidebar(workspaceId), chatKeys.threads(workspaceId)];
const replies = chatKeys.replies(
  workspaceId,
  conversationId,
  ExternalId.make("1.0")
);

test.each([
  7, 8,
])("a cold head of %i does not discard a live arrival at 7", async (head) => {
  const key = chatKeys.messages(workspaceId, conversationId);
  const earlier = chatMessage("1.0", "2026-01-01T00:00:00.000Z");
  const arrived = chatMessage("2.0", "2026-01-01T00:00:01.000Z");
  queryClient.setQueryData(key, page([earlier]));
  stored = { events: [], through: head };
  const { close, source } = connect();
  await reopen(source());
  expect(listed).toEqual([Number.MAX_SAFE_INTEGER]);
  invalidated = [];
  const live = frame(workspaceId, arrived);
  source().onmessage?.(live);
  expect(queryClient.getQueryData<MessagePage>(key)?.messages).toEqual([
    earlier,
    arrived,
  ]);
  expect(invalidated).not.toContainEqual(key);
  expect(invalidated).not.toContainEqual(chatKeys.workspace(workspaceId));
  expect(invalidated).not.toEqual([]);
  invalidated = [];
  source().onmessage?.(live);
  expect(invalidated).toEqual([]);
  expect(listed).toEqual([Number.MAX_SAFE_INTEGER]);
  source().listeners.get("resync")?.(message("{}"));
  await Bun.sleep(0);
  expect(listed).toEqual([Number.MAX_SAFE_INTEGER, 7]);
  close();
});

test("a cold stream refreshes reads that may predate its event baseline", async () => {
  const { close, source } = connect();
  await reopen(source());
  expect(listed).toEqual([Number.MAX_SAFE_INTEGER]);
  expect(invalidated).toEqual(reads);
  close();
});

test("an empty resync from a cold head does not make that head a live cursor", async () => {
  const { close, source } = connect();
  await reopen(source());
  source().listeners.get("resync")?.(message("{}"));
  await Bun.sleep(0);
  expect(listed).toEqual([Number.MAX_SAFE_INTEGER, 7]);
  source().onmessage?.(threadFrame(7));
  expect(invalidated).toContainEqual(replies);
  close();
});

test("a brief drop catches up from the event log without refetching reads, and live frames keep arriving", async () => {
  const { close, reconnect, source } = connect();
  await reopen(source());
  invalidated = [];
  source().onerror?.(new Event("error"));
  reconnect();
  await reopen(source());
  expect(listed).toEqual([Number.MAX_SAFE_INTEGER, 7]);
  expect(invalidated).toEqual([]);
  source().onmessage?.(threadFrame(8));
  expect(invalidated).toContainEqual(replies);
  close();
});

test("a stream back after a long gap refetches the sidebar and threads once", async () => {
  const { close, reconnect, source } = connect();
  await reopen(source());
  invalidated = [];
  source().onerror?.(new Event("error"));
  source().onerror?.(new Event("error"));
  setSystemTime(new Date(Date.now() + READS_GAP_MS));
  reconnect();
  await reopen(source());
  expect(invalidated).toEqual(reads);
  invalidated = [];
  await reopen(source());
  expect(invalidated).toEqual([]);
  close();
});

test("closing before the first live frame does not park an unapplied cold head", async () => {
  const key = chatKeys.messages(workspaceId, conversationId);
  const earlier = chatMessage("1.0", "2026-01-01T00:00:00.000Z");
  const arrived = chatMessage("2.0", "2026-01-01T00:00:01.000Z");
  queryClient.setQueryData(key, page([earlier]));
  const first = connect();
  await reopen(first.source());
  expect(savedResumes([])).toEqual([]);
  first.close();
  const second = connect();
  await reopen(second.source());
  second.source().onmessage?.(frame(workspaceId, arrived));
  expect(queryClient.getQueryData<MessagePage>(key)?.messages).toEqual([
    earlier,
    arrived,
  ]);
  expect(listed).toEqual([Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]);
  second.close();
});

test("a cold head arriving after teardown cannot replace the remounted stream's cursor", async () => {
  const pending = Promise.withResolvers<ChatEventPage>();
  const first = connect(() => pending.promise);
  await reopen(first.source());
  first.close();

  const second = connect();
  await reopen(second.source());
  second.source().onmessage?.(threadFrame(7));
  invalidated = [];
  pending.resolve({ events: [], through: 8 });
  await Bun.sleep(0);

  expect(savedResumes([]).map(({ through }) => through)).toEqual([7]);
  expect(invalidated).toEqual([]);
  second.close();
});

test("a view remount recovers a message missed before the first live frame", async () => {
  queryClient = new QueryClient();
  const earlier = chatMessage("1.0", "2026-01-01T00:00:00.000Z");
  const arrived = chatMessage("2.0", "2026-01-01T00:00:05.000Z");
  const options = messagesQuery(workspaceId, conversationId);
  const fetchPage = spyOn(
    { fetch: async () => page([earlier, arrived]) },
    "fetch"
  );
  queryClient.setQueryData(options.queryKey, page([earlier]));
  const observer = new QueryObserver(queryClient, {
    ...options,
    queryFn: fetchPage,
  });
  const leave = observer.subscribe(() => undefined);
  const first = connect();
  await reopen(first.source());
  expect(fetchPage).not.toHaveBeenCalled();

  leave();
  first.close();

  const leaveAgain = observer.subscribe(() => undefined);
  const second = connect();
  try {
    await reopen(second.source());
    expect(observer.getCurrentResult().data?.messages).toEqual([
      earlier,
      arrived,
    ]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    const live = frame(workspaceId, arrived);
    second.source().onmessage?.(live);
    second.source().onmessage?.(live);
    expect(observer.getCurrentResult().data?.messages).toEqual([
      earlier,
      arrived,
    ]);
  } finally {
    leaveAgain();
    second.close();
  }
});

test("a stream reopened after a view switch resumes from the last cursor, and live frames keep arriving", async () => {
  const first = connect();
  await reopen(first.source());
  first.source().onmessage?.(threadFrame(7));
  first.close();
  invalidated = [];
  stored = { events: [threadChanged(8)], through: 9 };
  const second = connect();
  await reopen(second.source());
  expect(listed).toEqual([Number.MAX_SAFE_INTEGER, 7]);
  expect(invalidated).toContainEqual(replies);
  expect(invalidated).not.toContainEqual(chatKeys.workspace(workspaceId));
  invalidated = [];
  second.source().onmessage?.(threadFrame(10));
  expect(invalidated).toContainEqual(replies);
  second.close();
});

test("a stream opened after a reload replays from the saved cursor", async () => {
  resumeRestored(queryClient, [
    { scope: `chat:${workspaceId}`, since: 0, through: 5, hashes: [] },
  ]);
  stored = { events: [threadChanged(6)], through: 7 };
  const { close, source } = connect();
  await reopen(source());
  expect(listed).toEqual([5]);
  expect(invalidated).not.toContainEqual(chatKeys.workspace(workspaceId));
  expect(invalidated).toContainEqual(
    chatKeys.replies(workspaceId, conversationId, ExternalId.make("1.0"))
  );
  close();
});

test("events already covered by a saved cursor are not applied twice", async () => {
  resumeRestored(queryClient, [
    { scope: `chat:${workspaceId}`, since: 0, through: 7, hashes: [] },
  ]);
  const { close, source } = connect();
  await reopen(source());
  invalidated = [];
  source().onmessage?.(
    message(
      JSON.stringify(
        Schema.encodeSync(ChatChangedFrame)({
          workspaceId,
          seq: 8,
          events: [threadChanged(6), threadChanged(8)],
          arrived: [],
        })
      )
    )
  );
  expect(invalidated).toEqual([
    chatKeys.replies(workspaceId, conversationId, ExternalId.make("1.0")),
    chatKeys.messages(workspaceId, conversationId),
    chatKeys.threads(workspaceId),
    chatKeys.sidebar(workspaceId),
    chatKeys.activity(workspaceId),
    chatKeys.assistant,
  ]);
  invalidated = [];
  source().onmessage?.(
    message(
      JSON.stringify(
        Schema.encodeSync(ChatChangedFrame)({
          workspaceId,
          seq: 8,
          events: [threadChanged(8)],
          arrived: [],
        })
      )
    )
  );
  expect(invalidated).toEqual([]);
  close();
});

test("a gap too long to replay refetches the workspace", async () => {
  const { close, source } = connect();
  await reopen(source());
  stored = {
    events: Array.from({ length: CHAT_EVENT_PAGE }, (_, index) =>
      threadChanged(8 + index)
    ),
    through: 7 + CHAT_EVENT_PAGE,
  };
  await reopen(source());
  await Bun.sleep(0);
  expect(invalidated).toContainEqual(chatKeys.workspace(workspaceId));
  close();
});

test("the stream listens for every live frame and closes cleanly", () => {
  const { close, source } = connect();
  const first = source();
  first.readyState = OPEN;
  expect([...first.listeners.keys()].sort()).toEqual([
    "agent-status",
    "ambient",
    "canvas",
    "presence",
    "resync",
    "typing",
  ]);
  close();
  expect(first.readyState).toBe(CLOSED);
});

test("an ambient change refreshes the assistant views and nothing else in chat", () => {
  const { close, source } = connect();
  source().listeners.get("ambient")?.(
    message(
      JSON.stringify({
        workspaceId,
        conversationId,
        messageId: "1700000000.000100",
      })
    )
  );
  expect(invalidated).toEqual([["chat", "assistant"]]);
  close();
});

test("a malformed ambient frame is ignored", () => {
  const { close, source } = connect();
  source().listeners.get("ambient")?.(message('{"workspaceId":1}'));
  expect(invalidated).toEqual([]);
  close();
});
