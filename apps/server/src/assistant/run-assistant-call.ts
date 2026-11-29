import type { RunAssistantCall } from "@avazal/ambient/domain/jobs";
import { Context, Effect, Layer } from "effect";
import { makePersonCalls } from "../public/public-api";
import { makeDashboardApp } from "../routes/api";

export class AssistantCalls extends Context.Tag(
  "@avazal/server/AssistantCalls"
)<
  AssistantCalls,
  { readonly run: (job: RunAssistantCall) => Effect.Effect<void> }
>() {}

export const AssistantCallsNoop = Layer.succeed(
  AssistantCalls,
  AssistantCalls.of({
    run: () => Effect.void.pipe(Effect.withSpan("AssistantCalls.run")),
  })
);

export const AssistantCallsLive = Layer.scoped(
  AssistantCalls,
  Effect.gen(function* () {
    const dashboard = yield* makeDashboardApp;
    const calls = yield* makePersonCalls(dashboard.app);
    return AssistantCalls.of({
      run: (job) =>
        calls.call(job.actor, job.action).pipe(
          Effect.catchTag("PersonCallFailed", (failed) =>
            Effect.logWarning("assistant call refused").pipe(
              Effect.annotateLogs({ status: failed.status })
            )
          ),
          Effect.asVoid,
          Effect.withSpan("AssistantCalls.run"),
          Effect.annotateLogs({ tool: job.action.tool })
        ),
    });
  })
);
