import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  createOutbox,
  hasLanded,
  isPendingId,
  type OutboxEntry,
  pendingId,
  pendingMessage,
  rowKey,
  settle,
  streamEntries,
  threadEntries,
  unlanded,
  withStreamMessage,
} from "@/chat/composer/outbox/outbox";
import { fixtureConversation } from "@/components/dev/chat/fixtures/chat-fixture-board";

const board = chatBoard(new Date("2026-10-25T11:00:00Z"));
const first = board.conversations[0];
if (first === undefined) {
  throw new Error("the board has conversations");
}
const conversation = fixtureConversation(first);
const design = conversation.id;
const eng = ConversationId.make("chcv_eng");
const rootId = ExternalId.make("1729500000.000100");
const me = ExternalId.make("U0CHARLIE");
const at = new Date("2026-10-25T11:05:00Z");

const entry = (id: string, fields: Partial<OutboxEntry> = {}): OutboxEntry => ({
  id: pendingId(id),
  conversationId: design,
  workspaceId: conversation.workspaceId,
  threadRootId: null,
  broadcast: false,
  content: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: id }] }],
  },
  files: [],
  createdAt: at,
  status: { _tag: "Sending" },
  ...fields,
});

describe("outbox", () => {
  test("adds, fails and removes entries and tells subscribers", () => {
    const outbox = createOutbox();
    const seen: number[] = [];
    const stop = outbox.subscribe(() => seen.push(outbox.entries().length));
    outbox.add(entry("a"));
    outbox.add(entry("b"));
    outbox.setStatus(pendingId("a"), {
      _tag: "Failed",
      reason: "Slack didn't respond",
    });
    outbox.remove(pendingId("b"));
    stop();
    outbox.remove(pendingId("a"));
    expect(seen).toEqual([1, 2, 2, 1]);
    expect(outbox.entries()).toEqual([]);
  });

  test("the stream shows top-level and broadcast replies; the thread its own", () => {
    const entries = [
      entry("top"),
      entry("reply", { threadRootId: rootId }),
      entry("broadcast", { threadRootId: rootId, broadcast: true }),
      entry("elsewhere", { conversationId: eng }),
    ];
    expect(streamEntries(entries, design).map((item) => item.id)).toEqual([
      pendingId("top"),
      pendingId("broadcast"),
    ]);
    expect(
      threadEntries(entries, design, rootId).map((item) => item.id)
    ).toEqual([pendingId("reply"), pendingId("broadcast")]);
  });

  test("a pending message is the viewer's, now, with the uploaded files", () => {
    const message = pendingMessage(
      entry("a", {
        files: [
          {
            fileId: ExternalId.make("F1"),
            name: "plan.pdf",
            mimeType: "application/pdf",
            size: 2048,
          },
        ],
      }),
      me
    );
    expect([message.id, message.author, message.sentAt]).toEqual([
      pendingId("a"),
      { _tag: "Member", memberId: me },
      at,
    ]);
    expect(
      message.files.map((file) => [file.id, file.name, file.size])
    ).toEqual([["F1", "plan.pdf", 2048]]);
  });

  test("a sent message lands once, in time order", () => {
    const sent = {
      ...pendingMessage(entry("x"), me),
      id: ExternalId.make("2"),
    };
    const earlier = {
      ...sent,
      id: ExternalId.make("1"),
      sentAt: new Date("2026-10-25T11:00:00Z"),
    };
    const page: MessagePage = {
      conversation,
      messages: [sent],
      members: [],
      readCursor: null,
      hasOlder: false,
      hasNewer: false,
      backfilling: false,
    };
    expect(withStreamMessage(page, sent)).toEqual(page);
    expect(
      withStreamMessage(page, earlier).messages.map((message) => message.id)
    ).toEqual([ExternalId.make("1"), ExternalId.make("2")]);
  });

  test("a message that may have sent hides once its synced copy arrives", () => {
    const unsure = entry("hello  there", { status: { _tag: "Unconfirmed" } });
    const syncing = entry("on its way", { status: { _tag: "Unsynced" } });
    const failed = entry("hello there", {
      status: { _tag: "Failed", reason: "No access" },
    });
    const synced = {
      ...pendingMessage(entry("hello there"), me),
      id: ExternalId.make("1729500000.000200"),
      sentAt: new Date("2026-10-25T11:04:30Z"),
    };
    expect(hasLanded(unsure, [synced], me)).toBe(true);
    expect(hasLanded(unsure, [synced], null)).toBe(false);
    expect(unlanded([unsure, syncing, failed], [synced], me)).toEqual([
      syncing,
      failed,
    ]);
  });

  test("a text send still sending hides once its synced copy arrives", () => {
    const sending = entry("shipping today");
    const copy = {
      ...pendingMessage(sending, me),
      id: ExternalId.make("1729500000.000500"),
    };
    expect(unlanded([sending], [copy], me)).toEqual([]);
  });

  test("a file send still sending hides once its synced copy arrives", () => {
    const file = {
      fileId: ExternalId.make("F0SHOT"),
      name: "shot.png",
      mimeType: "image/png",
      size: 10,
    };
    const sending = entry("look", { files: [file] });
    const text = entry("look");
    const copy = {
      ...pendingMessage(sending, me),
      id: ExternalId.make("1729500000.000400"),
    };
    expect(unlanded([sending, text], [copy], me)).toEqual([text]);
  });

  test("an older or someone else's message with the same text is not the copy", () => {
    const unsure = entry("ok", { status: { _tag: "Unconfirmed" } });
    const copy = {
      ...pendingMessage(entry("ok"), me),
      id: ExternalId.make("1729500000.000300"),
    };
    const older = { ...copy, sentAt: new Date("2026-10-25T10:00:00Z") };
    const theirs = {
      ...copy,
      author: { _tag: "Member" as const, memberId: ExternalId.make("U0PRIYA") },
    };
    expect(hasLanded(unsure, [older, theirs], me)).toBe(false);
  });
});

test("delivery confirmation ignores other conversations and already-visible copies", () => {
  const queued = entry("hi bro");
  const copy = {
    ...pendingMessage(queued, me),
    id: ExternalId.make("1793216400.000001"),
  };
  expect(hasLanded(queued, [{ ...copy, conversationId: eng }], me)).toBe(false);
  expect(hasLanded({ ...queued, seenMessageIds: [copy.id] }, [copy], me)).toBe(
    false
  );
});

test("confirmation compares attachment identities and reply destinations", () => {
  const queued = entry("file", {
    files: [
      {
        fileId: ExternalId.make("F1"),
        name: "file.txt",
        mimeType: "text/plain",
        size: 1,
      },
    ],
  });
  const copy = {
    ...pendingMessage(queued, me),
    id: ExternalId.make("1793216401.123456"),
  };
  expect(hasLanded(queued, [copy], me)).toBe(true);
  expect(
    hasLanded(
      queued,
      [
        {
          ...copy,
          files: copy.files.map((file) => ({
            ...file,
            id: ExternalId.make("F2"),
          })),
        },
      ],
      me
    )
  ).toBe(false);
  expect(hasLanded({ ...queued, threadRootId: rootId }, [copy], me)).toBe(
    false
  );
});

test("pending ids are recognised and landed ids are not", () => {
  expect(isPendingId(pendingId("abc"))).toBe(true);
  expect(isPendingId("1800000000.000100")).toBe(false);
});

test("settled bookkeeping keeps only the newest five hundred rows", () => {
  for (let index = 0; index <= 500; index++) {
    settle(pendingId(`cap${index}`), ExternalId.make(`CAP${index}`));
  }
  expect(rowKey(ExternalId.make("CAP0"))).toBe("CAP0");
  expect(rowKey(ExternalId.make("CAP1"))).toBe(pendingId("cap1"));
  expect(rowKey(ExternalId.make("CAP500"))).toBe(pendingId("cap500"));
});
