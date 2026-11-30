import type { DraftFailed } from "@avazal/ambient/ports/tracking-reply";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import { Context, type Effect, Schema } from "effect";

export const THREAD_FACTS_MAX = 10;

export const ShippedWork = Schema.Union(
  Schema.TaggedStruct("Pull", {
    title: Schema.String,
    body: Schema.optional(Schema.String),
  }),
  Schema.TaggedStruct("Issue", { title: Schema.String })
);
export type ShippedWork = typeof ShippedWork.Type;

export const ReplyFacts = Schema.Struct({
  ask: Schema.String,
  thread: Schema.Array(Schema.String).pipe(Schema.maxItems(THREAD_FACTS_MAX)),
  work: ShippedWork,
  ownerName: Schema.String,
  shared: Schema.Boolean,
});
export type ReplyFacts = typeof ReplyFacts.Type;

export class TrackingFacts extends Context.Tag("@avazal/ai/TrackingFacts")<
  TrackingFacts,
  {
    readonly facts: (
      tracking: TrackingView
    ) => Effect.Effect<ReplyFacts, DraftFailed>;
  }
>() {}
