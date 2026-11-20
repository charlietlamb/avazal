import { beforeEach, expect, spyOn, test } from "bun:test";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { ChatChangedFrame } from "@avazal/schema/chat/live-events";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { EMPTY_RICH_TEXT } from "@avazal/schema/chat/messages/rich-text";
import { QueryClient, type QueryKey } from "@tanstack/react-query";
import { Schema } from "effect";
import { chatKeys } from "@/chat/data/chat-keys";
import { connectChatEvents } from "@/chat/realtime/chat-event-stream";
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
beforeEach(() => {
  invalidated = [];
  queryClient = new QueryClient();
  spyOn(queryClient, "invalidateQueries").mockImplementation((filters) => {
    invalidated.push(filters?.queryKey ?? []);
    return Promise.resolve();
  });
});

const connect = () => {
  const sources: FakeSource[] = [];
  const close = connectChatEvents({
    create: () => {
      const source = fakeSource();
      sources.push(source);
      return source;
    },
    queryClient,
    workspaceId,
  });
  return { close, source: () => sources.at(-1) as FakeSource };
};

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
  ]);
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

test("only a reopened stream refreshes the workspace; resync refreshes all chat", () => {
  const { close, source } = connect();
  const first = source();
  first.readyState = OPEN;
  first.onopen?.(new Event("open"));
  expect(invalidated).toEqual([]);
  first.onopen?.(new Event("open"));
  expect(invalidated).toEqual([chatKeys.workspace(workspaceId)]);
  first.listeners.get("resync")?.(message("{}"));
  expect(invalidated.at(-1)).toEqual(chatKeys.all);
  expect([...first.listeners.keys()].sort()).toEqual([
    "agent-status",
    "canvas",
    "presence",
    "resync",
    "typing",
  ]);
  close();
  expect(first.readyState).toBe(CLOSED);
});
