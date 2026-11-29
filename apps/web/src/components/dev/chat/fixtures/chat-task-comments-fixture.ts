import { plain } from "@avazal/fixtures/chat-board-builders";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { CanvasComments } from "@avazal/schema/documents/canvas-comments";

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

const LEGAL_THREAD = ExternalId.make("1793500000.000100");
const EURO_THREAD = ExternalId.make("1793500000.000400");

export const FIXTURE_CANVAS_COMMENTS: CanvasComments = {
  threads: [
    {
      id: LEGAL_THREAD,
      text: "*Legal.* Fine with everything except clause 7.2, per <#redlines|Re: Pilot contract redlines>.",
      replyCount: 2,
      memberIds: [ExternalId.make("U0DANIEL"), ExternalId.make("U0MAYA")],
      latestReplyAt: new Date("2026-11-02T09:30:00Z"),
    },
    {
      id: EURO_THREAD,
      text: "Do we bill the EU region in euros from day one, or convert at month end?",
      replyCount: 1,
      memberIds: [ExternalId.make("U0MAYA")],
      latestReplyAt: new Date("2026-11-03T14:20:00Z"),
    },
  ],
  complete: true,
};

export const fixtureTaskComments = (
  conversationId: ConversationId
): ReadonlyMap<string, readonly ChatMessage[]> =>
  new Map([
    [
      LEGAL_THREAD,
      [
        taskComment(
          conversationId,
          "1793500000.000200",
          "U0DANIEL",
          new Date("2026-11-02T08:05:00Z"),
          plain("Ana is redrafting 7.2 so retention ends with the pilot.")
        ),
        taskComment(
          conversationId,
          "1793500000.000300",
          "U0MAYA",
          new Date("2026-11-02T09:30:00Z"),
          plain("Great, I'll send it to Northwind as soon as it lands.")
        ),
      ],
    ],
    [
      EURO_THREAD,
      [
        taskComment(
          conversationId,
          "1793500000.000500",
          "U0MAYA",
          new Date("2026-11-03T14:20:00Z"),
          plain("Finance prefers euros from day one.")
        ),
      ],
    ],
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
