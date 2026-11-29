import { RunStore } from "@avazal/agents/repositories/run-store";
import { Artifacts } from "@avazal/agents/services/artifacts";
import { Asks } from "@avazal/agents/services/asks";
import { CurrentMember, type RunGrant } from "@avazal/schema/principal";
import { OutsideRun } from "@avazal/schema/public/agent-authentication";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Option } from "effect";

const currentRun = CurrentMember.pipe(
  Effect.flatMap((member) => Option.fromNullable(member.agent?.run)),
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
      const artifacts = yield* Artifacts;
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
        .handle("artifact", ({ payload }) =>
          currentRun.pipe(
            Effect.flatMap((grant) => store.row(grant.runId)),
            Effect.flatMap(Effect.orDie),
            Effect.flatMap((run) => artifacts.save(run, payload)),
            Effect.withSpan("PublicRuns.artifact")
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
