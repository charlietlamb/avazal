import { Schema } from "effect";
import { ReplyFacts } from "../src/services/tracking/reply-facts";

export const TrackingReplyCase = Schema.Struct({
  id: Schema.String,
  facts: ReplyFacts,
  mustConvey: Schema.Array(Schema.String),
});
export type TrackingReplyCase = typeof TrackingReplyCase.Type;

export const TrackingReplyCaseFile = Schema.Array(TrackingReplyCase);
