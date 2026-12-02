import { describe, expect, test } from "bun:test";
import type {
  MessagePage,
  SidebarPage,
  ThreadPage,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import fc from "fast-check";
import {
  cursorAt,
  edited,
  pinnedAs,
  reacted,
  readsThrough,
  tombstoned,
  unreadCount,
  unreadTarget,
  updateMessagePage,
  updateThreadPage,
  updateThreadsPage,
  withSidebarUnread,
} from "@/chat/messages/message-cache";

const design = ConversationId.make("chcv_design");
const eng = ConversationId.make("chcv_eng");
const me = ExternalId.make("U0ME");
const maya = ExternalId.make("U0MAYA");

const message = (
  id: string,
  sentAt: string,
  author = "U0MAYA",
  conversationId = design
): ChatMessage => ({
  conversationId,
  id: ExternalId.make(id),
  sentAt: new Date(sentAt),
  author: { _tag: "Member", memberId: ExternalId.make(author) },
  kind: "message",
  system: null,
  content: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: `m${id}` }] }],
  },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

const withReactions = (
  base: ChatMessage,
  reactions: ChatMessage["reactions"]
): ChatMessage => ({ ...base, reactions });

describe("reacted", () => {
  const base = withReactions(message("1", "2026-10-25T09:00:00Z"), [
    { emoji: "eyes", count: 1, memberIds: [maya] },
  ]);

  test("adds the viewer to an existing reaction", () => {
    expect(reacted("eyes", me, true)(base).reactions).toEqual([
      { emoji: "eyes", count: 2, memberIds: [maya, me] },
    ]);
  });

  test("appends a new reaction", () => {
    expect(reacted("tada", me, true)(base).reactions).toEqual([
      { emoji: "eyes", count: 1, memberIds: [maya] },
      { emoji: "tada", count: 1, memberIds: [me] },
    ]);
  });

  test("adding twice keeps one viewer entry", () => {
    const twice = reacted("eyes", me, true)(reacted("eyes", me, true)(base));
    expect(twice.reactions).toEqual([
      { emoji: "eyes", count: 2, memberIds: [maya, me] },
    ]);
  });

  test("removing the last member drops the pill, others stay", () => {
    const mine = withReactions(message("1", "2026-10-25T09:00:00Z"), [
      { emoji: "eyes", count: 2, memberIds: [maya, me] },
      { emoji: "tada", count: 1, memberIds: [me] },
    ]);
    expect(reacted("tada", me, false)(mine).reactions).toEqual([
      { emoji: "eyes", count: 2, memberIds: [maya, me] },
    ]);
    expect(reacted("eyes", me, false)(mine).reactions).toEqual([
      { emoji: "eyes", count: 1, memberIds: [maya] },
      { emoji: "tada", count: 1, memberIds: [me] },
    ]);
  });

  test("removing a reaction the viewer never made changes nothing", () => {
    expect(reacted("eyes", me, false)(base).reactions).toEqual([
      { emoji: "eyes", count: 1, memberIds: [maya] },
    ]);
  });
});

describe("message updates", () => {
  test("tombstone empties content, files, reactions and pin", () => {
    const at = new Date("2026-10-25T10:00:00Z");
    const pinned = {
      ...withReactions(message("1", "2026-10-25T09:00:00Z"), [
        { emoji: "eyes", count: 1, memberIds: [maya] },
      ]),
      pinned: true,
    };
    const dead = tombstoned(at)(pinned);
    expect({
      blocks: dead.content.blocks.length,
      reactions: dead.reactions.length,
      pinned: dead.pinned,
      deletedAt: dead.deletedAt?.toISOString(),
    }).toEqual({
      blocks: 0,
      reactions: 0,
      pinned: false,
      deletedAt: "2026-10-25T10:00:00.000Z",
    });
  });

  test("edit replaces content and stamps editedAt", () => {
    const content = {
      blocks: [
        {
          _tag: "Section" as const,
          inlines: [{ _tag: "Text" as const, text: "new" }],
        },
      ],
    };
    const next = edited(
      content,
      new Date("2026-10-25T11:00:00Z")
    )(message("1", "2026-10-25T09:00:00Z"));
    expect([next.content, next.editedAt?.toISOString()]).toEqual([
      content,
      "2026-10-25T11:00:00.000Z",
    ]);
  });

  test("pin sets the flag", () => {
    expect(pinnedAs(true)(message("1", "2026-10-25T09:00:00Z")).pinned).toBe(
      true
    );
  });
});

describe("updateThreadPage", () => {
  test("patches the root and the matching reply only, in the right conversation", () => {
    const page: ThreadPage = {
      root: message("1", "2026-10-25T09:00:00Z"),
      replies: [
        message("2", "2026-10-25T09:01:00Z"),
        message("3", "2026-10-25T09:02:00Z"),
      ],
      members: [],
    };
    const pinReply = updateThreadPage(
      page,
      { conversationId: design, messageId: ExternalId.make("3") },
      pinnedAs(true)
    );
    expect(pinReply.replies.map((reply) => reply.pinned)).toEqual([
      false,
      true,
    ]);
    const otherConversation = updateThreadPage(
      page,
      { conversationId: eng, messageId: ExternalId.make("1") },
      pinnedAs(true)
    );
    expect(otherConversation.root.pinned).toBe(false);
  });
});

describe("structural sharing", () => {
  const thread: ThreadPage = {
    root: message("1", "2026-10-25T09:00:00Z"),
    replies: [message("2", "2026-10-25T09:01:00Z")],
    members: [],
  };
  const missing = { conversationId: design, messageId: ExternalId.make("9") };

  test("pages without the target keep their identity", () => {
    const threads = {
      threads: [thread],
      members: [],
    } as unknown as ThreadsPage;
    expect(updateThreadsPage(threads, missing, pinnedAs(true))).toBe(threads);
    expect(updateThreadPage(thread, missing, pinnedAs(true))).toBe(thread);
  });

  test("only the touched message is replaced", () => {
    const page = {
      messages: [...thread.replies, thread.root],
    } as unknown as MessagePage;
    const next = updateMessagePage(
      page,
      { conversationId: design, messageId: ExternalId.make("1") },
      pinnedAs(true)
    );
    expect(next.messages[0]).toBe(page.messages[0]);
    expect(next.messages[1]?.pinned).toBe(true);
  });
});

describe("read state", () => {
  const messages = [
    message("1", "2026-10-25T09:00:00Z"),
    message("2", "2026-10-25T09:01:00Z", "U0ME"),
    message("3", "2026-10-25T09:02:00Z"),
    message("4", "2026-10-25T09:03:00Z"),
  ];

  test("mark unread targets the message before the chosen one", () => {
    expect(unreadTarget(messages, ExternalId.make("3"))?.id).toBe(
      ExternalId.make("2")
    );
    expect(unreadTarget(messages, ExternalId.make("2"))?.id).toBe(
      ExternalId.make("1")
    );
  });

  test("the first loaded message has no target", () => {
    expect(unreadTarget(messages, ExternalId.make("1"))).toBe(null);
    expect(unreadTarget(messages, ExternalId.make("9"))).toBe(null);
  });

  test("unread counts messages from others after the cursor", () => {
    const cursor = {
      conversationId: design,
      messageId: ExternalId.make("1"),
      at: new Date("2026-10-25T09:00:00Z"),
    };
    expect(unreadCount(messages, cursor, me)).toBe(2);
  });

  test("a cursor reads through its own message and older ones", () => {
    const cursor = {
      conversationId: design,
      messageId: ExternalId.make("3"),
      at: new Date("2026-10-25T09:02:00Z"),
    };
    expect(messages.map((entry) => readsThrough(cursor, entry))).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(readsThrough(null, messages[0] as ChatMessage)).toBe(false);
  });

  test("optimistic mark unread preserves Slack microsecond order within the cursor millisecond", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 0, max: 999 }), { minLength: 2 }),
        fc.nat(),
        (micros, offset) => {
          const ordered = micros
            .toSorted((a, b) => a - b)
            .map((micro) =>
              message(
                `1800000000.123${String(micro).padStart(3, "0")}`,
                "2027-01-15T08:00:00.123Z"
              )
            );
          const split = 1 + (offset % (ordered.length - 1));
          const selected = ordered[split];
          if (selected === undefined) {
            throw new Error("Expected a message to mark unread");
          }
          const target = unreadTarget(ordered, selected.id);
          if (target === null) {
            throw new Error("Expected the preceding message");
          }
          const cursor = cursorAt(target);
          expect(
            ordered.filter((entry) => readsThrough(cursor, entry))
          ).toEqual(ordered.slice(0, split));
          expect(unreadCount(ordered, cursor, me)).toBe(ordered.length - split);
        }
      ),
      { seed: 918_202, numRuns: 300 }
    );
  });

  test("sidebar unread clears mentions only when read", () => {
    const page = {
      workspace: null,
      members: [],
      rows: [
        {
          conversation: { id: design },
          unread: 3,
          mentions: 1,
          muted: false,
          closed: false,
        },
        {
          conversation: { id: eng },
          unread: 5,
          mentions: 2,
          muted: false,
          closed: false,
        },
      ],
    } as unknown as SidebarPage;
    const counts = (next: SidebarPage) =>
      next.rows.map((row) => [row.unread, row.mentions]);
    expect(counts(withSidebarUnread(page, design, 0))).toEqual([
      [0, 0],
      [5, 2],
    ]);
    expect(counts(withSidebarUnread(page, design, 2))).toEqual([
      [2, 1],
      [5, 2],
    ]);
  });
});
