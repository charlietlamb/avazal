import { describe, expect, test } from "bun:test";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { commentMessages } from "../src/services/tasks/task-comment-messages";

const CHANNEL = ExternalId.make("C0LIST");
const TEAM = ConversationId.make("chcv_team");
const REPLY = ExternalId.make("1793618296.050289");
const MAYA = ExternalId.make("U0MAYA");

const changes: readonly ChatChange[] = [
  {
    _tag: "MessageUpserted",
    conversationId: CHANNEL,
    message: {
      id: REPLY,
      sentAt: new Date("2026-11-02T11:18:16Z"),
      author: { _tag: "Member", memberId: MAYA },
      kind: "message",
      system: null,
      content: {
        blocks: [
          { _tag: "Section", inlines: [{ _tag: "Text", text: "On it" }] },
        ],
      },
      attachments: [],
      thread: {
        rootId: ExternalId.make("1793618254.939639"),
        replyCount: 0,
        replyMemberIds: [],
        latestReplyAt: null,
        broadcast: false,
        locked: false,
      },
      editedAt: null,
      restricted: null,
      fileIds: [],
      pinned: false,
    },
  },
  {
    _tag: "ReactionsReplaced",
    conversationId: CHANNEL,
    messageId: REPLY,
    reactions: [{ emoji: "eyes", memberIds: [MAYA] }],
  },
];

describe("comment messages", () => {
  test("turn a provider thread into plain chat messages with reactions", () => {
    const [message, ...rest] = commentMessages(TEAM, changes);
    expect(rest).toEqual([]);
    expect(message).toMatchObject({
      id: REPLY,
      conversationId: TEAM,
      thread: null,
      files: [],
      pinned: false,
      deletedAt: null,
      reactions: [{ emoji: "eyes", count: 1, memberIds: [MAYA] }],
    });
  });
});
