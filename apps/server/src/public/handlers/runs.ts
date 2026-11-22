import { RunStore } from "@avazal/agents/repositories/run-store";
import { Asks } from "@avazal/agents/services/asks";
import { PublicApi } from "@avazal/schema/public/public-api";
import { OutsideRun, type RunGrant } from "@avazal/schema/public/runs";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { CurrentRun } from "../run-gate";

const currentRun = Effect.serviceOption(CurrentRun).pipe(
  Effect.flatten,
  Effect.mapError(
    () =>
      new OutsideRun({
        message:
          "This tool only works inside a run Avazal handed to you. Outside a run there is nobody to report to or ask.",
      })
  )
);

const runOf = (grant: RunGrant) => ({
  id: grant.runId,
  organizationId: grant.organizationId,
});

export const PublicRunsLive = HttpApiBuilder.group(
  PublicApi,
  "runs",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* RunStore;
      const asks = yield* Asks;
      return handlers
        .handle("report", ({ payload }) =>
          currentRun.pipe(
            Effect.flatMap((grant) =>
              store.append(runOf(grant), [
                {
                  event: { _tag: "Reported", ...payload, source: "agent" },
                  key: null,
                },
              ])
            ),
            Effect.as({}),
            Effect.withSpan("PublicRuns.report")
          )
        )
        .handle("ask", ({ payload }) =>
          currentRun.pipe(
            Effect.flatMap((grant) => asks.create(runOf(grant), payload)),
            Effect.map((askId) => ({ status: "pending" as const, askId })),
            Effect.withSpan("PublicRuns.ask")
          )
        );
    })
);
