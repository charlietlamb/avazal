import { plain } from "@avazal/fixtures/chat-board-builders";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";

export const taskComment = (
  conversationId: ConversationId,
  id: string,
  memberId: string,
  sentAt: Date,
  content: RichText
): ChatMessage => ({
  conversationId,
  id: ExternalId.make(id),
  sentAt,
  author: { _tag: "Member", memberId: ExternalId.make(memberId) },
  kind: "message",
  system: null,
  content,
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

export const fixtureTaskComments = (
  conversationId: ConversationId
): ReadonlyMap<string, readonly ChatMessage[]> =>
  new Map([
    [
      "Rec0CREDIT",
      [
        taskComment(
          conversationId,
          "1793600000.000100",
          "U0DANIEL",
          new Date("2026-11-01T09:12:00Z"),
          plain(
            "Reset interval comes from the Stripe price, not the plan. Fix is to read it from the plan when it's prepaid."
          )
        ),
        taskComment(
          conversationId,
          "1793600000.000200",
          "U0MAYA",
          new Date("2026-11-01T10:40:00Z"),
          plain("Can you backfill Lumen and Craz once it ships?")
        ),
      ],
    ],
  ]);
