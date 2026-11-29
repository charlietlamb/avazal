import type { RunReaction } from "@avazal/ambient/domain/jobs";
import { Context, Effect, Layer } from "effect";

export class ReactionRuns extends Context.Tag("@avazal/server/ReactionRuns")<
  ReactionRuns,
  { readonly run: (job: RunReaction) => Effect.Effect<void> }
>() {}

export const ReactionRunsNoop = Layer.succeed(
  ReactionRuns,
  ReactionRuns.of({
    run: () => Effect.void.pipe(Effect.withSpan("ReactionRuns.run")),
  })
);
