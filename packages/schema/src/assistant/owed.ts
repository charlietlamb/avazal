import { Schema } from "effect";
import { MessageRef } from "../ambient/classification";
import { ConversationKind } from "../chat/chat";
import { describedId } from "../ids/prefixed-id";
import { MemberId } from "../principal";
import { TrackStage } from "./tracking";

export const OwedGroup = Schema.Literal("yours", "customers");
export type OwedGroup = typeof OwedGroup.Type;

export const OwedReason = Schema.Literal("direct", "thread", "customer");
export type OwedReason = typeof OwedReason.Type;

export const OwedItem = Schema.Struct({
  ref: MessageRef,
  conversationName: Schema.String,
  conversationKind: Schema.optional(ConversationKind),
  permalink: Schema.optional(Schema.String),
  threadId: Schema.optional(
    Schema.String.annotations({
      description: "The thread root's message id when the ask is in a thread.",
    })
  ),
  author: Schema.Struct({
    memberId: Schema.optional(
      describedId(MemberId, "The Slack member who asked, from people_list.")
    ),
    name: Schema.String,
    external: Schema.Boolean,
    workspace: Schema.optional(Schema.String),
  }),
  preview: Schema.String.pipe(Schema.maxLength(280)),
  askedAt: Schema.DateTimeUtc,
  group: OwedGroup,
  reason: OwedReason,
  urgent: Schema.Boolean,
  claimedBy: Schema.optional(
    Schema.Struct({
      memberId: describedId(MemberId, "The Slack member who claimed the ask."),
      name: Schema.String,
    })
  ),
  stage: TrackStage,
});
export type OwedItem = typeof OwedItem.Type;

export const OwedCursor = Schema.Struct({
  askedAt: Schema.DateTimeUtc,
  messageId: Schema.String.annotations({
    description: "The message id of the last item on the page.",
  }),
});
export type OwedCursor = typeof OwedCursor.Type;

export const OwedPage = Schema.Struct({
  items: Schema.Array(OwedItem),
  next: Schema.optional(OwedCursor),
});
export type OwedPage = typeof OwedPage.Type;

export const OwedCounts = Schema.Struct({
  yours: Schema.NonNegativeInt,
  customers: Schema.NonNegativeInt,
  urgent: Schema.NonNegativeInt,
});
export type OwedCounts = typeof OwedCounts.Type;

export const OwedMarkKind = Schema.Literal(
  "done",
  "not_mine",
  "not_ask",
  "snoozed"
);
export type OwedMarkKind = typeof OwedMarkKind.Type;

export const OwedMarkFields = {
  mark: OwedMarkKind,
  until: Schema.optional(Schema.DateTimeUtc),
};

export const untilIffSnoozed = (value: {
  readonly mark: OwedMarkKind;
  readonly until?: unknown;
}) =>
  (value.mark === "snoozed") === (value.until !== undefined) ||
  "until is required when snoozing and not allowed otherwise";

export const OwedMark = Schema.Struct(OwedMarkFields).pipe(
  Schema.filter(untilIffSnoozed)
);
export type OwedMark = typeof OwedMark.Type;
