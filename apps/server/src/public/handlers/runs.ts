import { RunStore } from "@avazal/agents/repositories/run-store";
import { Asks } from "@avazal/agents/services/asks";
import { CurrentMember } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer, Option } from "effect";
import { startAsk } from "../../assistant/claim-ask";
import { makeFeatureGate } from "../../workspace-features/feature-gate";
import { WorkspaceFeaturesLive } from "../../workspace-features/workspace-features";
import { askRefOf, trackingOf } from "../automations/ask-ids";
import { currentRun, personOnly, runOf } from "../automations/run-grant";

export const PublicRunsLive = HttpApiBuilder.group(
  PublicApi,
  "runs",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* RunStore;
      const asks = yield* Asks;
      const gated = yield* makeFeatureGate("assistant");
      return handlers
        .handle("create", ({ payload: { ask, agent } }) =>
          gated(
            Effect.gen(function* () {
              const member = yield* CurrentMember;
              const ref = yield* askRefOf(ask);
              return trackingOf(
                yield* startAsk(member, ref, Option.some(agent))
              );
            })
          ).pipe(Effect.withSpan("PublicRuns.create"))
        )
        .handle("update", ({ payload }) =>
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
            Effect.withSpan("PublicRuns.update")
          )
        )
        .handle("ask", ({ payload }) =>
          currentRun.pipe(
            Effect.flatMap((grant) => asks.create(runOf(grant), payload)),
            Effect.map((askId) => ({ status: "pending" as const, askId })),
            Effect.withSpan("PublicRuns.ask")
          )
        )
        .handle("answer", ({ payload: { id, ...answer } }) =>
          personOnly.pipe(
            Effect.flatMap((member) => asks.decide(member, id, answer)),
            Effect.as({}),
            Effect.withSpan("PublicRuns.answer"),
            Effect.annotateLogs({ askId: id })
          )
        );
    })
).pipe(Layer.provide(WorkspaceFeaturesLive));
