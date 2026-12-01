import { Schema } from "effect";
import { ExternalId, SlackMemberId, SlackMessageId } from "../ids";
import { LaterState } from "./saved";

export const SLACK_SAVED_MAX = 5000;

export const SlackSavedItem = Schema.Struct({
  conversationId: ExternalId,
  messageId: SlackMessageId,
  state: LaterState,
  remindAt: Schema.NullOr(Schema.Date),
  savedAt: Schema.Date,
});
export type SlackSavedItem = typeof SlackSavedItem.Type;

export const SlackSavedSnapshot = Schema.Struct({
  memberId: SlackMemberId,
  items: Schema.Array(SlackSavedItem).pipe(Schema.maxItems(SLACK_SAVED_MAX)),
});
export type SlackSavedSnapshot = typeof SlackSavedSnapshot.Type;

export const SlackSavedImported = Schema.Struct({
  saved: Schema.NonNegativeInt,
  removed: Schema.NonNegativeInt,
  fetching: Schema.NonNegativeInt,
  skipped: Schema.NonNegativeInt,
});
export type SlackSavedImported = typeof SlackSavedImported.Type;
