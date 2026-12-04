import { Schema } from "effect";
import { ExternalId, SlackMemberId, SlackThreadRootId } from "../ids";
import { RichText } from "./rich-text";

export const SLACK_DRAFTS_MAX = 1000;

export const SlackDraftItem = Schema.Struct({
  conversationId: ExternalId,
  threadRootId: Schema.NullOr(SlackThreadRootId),
  content: RichText,
  updatedAt: Schema.Date,
});
export type SlackDraftItem = typeof SlackDraftItem.Type;

export const SlackDraftsSnapshot = Schema.Struct({
  memberId: SlackMemberId,
  readAt: Schema.Date,
  drafts: Schema.Array(SlackDraftItem).pipe(Schema.maxItems(SLACK_DRAFTS_MAX)),
});
export type SlackDraftsSnapshot = typeof SlackDraftsSnapshot.Type;

export const SlackDraftsImported = Schema.Struct({
  saved: Schema.NonNegativeInt,
  kept: Schema.NonNegativeInt,
  removed: Schema.NonNegativeInt,
  skipped: Schema.NonNegativeInt,
});
export type SlackDraftsImported = typeof SlackDraftsImported.Type;
