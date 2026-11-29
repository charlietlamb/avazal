import type { TrackingView } from "@avazal/schema/assistant/tracking";
import { Context, type Effect, Schema } from "effect";

export const ReplyDraft = Schema.Struct({
  text: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(600)),
});
export type ReplyDraft = typeof ReplyDraft.Type;

export class DraftFailed extends Schema.TaggedError<DraftFailed>()(
  "DraftFailed",
  { message: Schema.String }
) {}

export class TrackingReply extends Context.Tag("@avazal/ambient/TrackingReply")<
  TrackingReply,
  {
    readonly draft: (
      tracking: TrackingView
    ) => Effect.Effect<ReplyDraft, DraftFailed>;
  }
>() {}
