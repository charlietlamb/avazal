import { stateOf } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Asks } from "@avazal/agents/services/asks";
import { isFinal } from "@avazal/harnesses/schema/run-state";
import { RunNotFound } from "@avazal/schema/agents/runs/errors";
import { CurrentMember } from "@avazal/schema/principal";
import { AskTracking } from "@avazal/schema/public/asks";
import {
  APPROVAL_OPERATIONS,
  RUN_STATUS_PATH,
} from "@avazal/schema/public/endpoints";
import { PublicApi } from "@avazal/schema/public/public-api";
import { RunAccepted } from "@avazal/schema/public/runs";
import { HttpApiBuilder, HttpServerResponse } from "@effect/platform";
import { Effect, Layer, Option } from "effect";
import { startAsk } from "../../assistant/claim-ask";
import { makeFeatureGate } from "../../workspace-features/feature-gate";
import { WorkspaceFeaturesLive } from "../../workspace-features/workspace-features";
import { askRefOf, trackingOf } from "../automations/ask-ids";
import { currentRun, personOnly, runOf } from "../automations/run-grant";

const QUOTED_VALUE = /"(?:[^"\\]|\\.)*"/g;
const RESPOND_ASYNC = /(?:^|,)\s*respond-async\s*(?=,|;|$)/i;

const createResponse = (tracking: AskTracking, prefer: string | undefined) => {
  const { runId } = tracking;
  if (
    runId !== undefined &&
    prefer !== undefined &&
    RESPOND_ASYNC.test(prefer.replace(QUOTED_VALUE, '""'))
  ) {
    return HttpServerResponse.schemaJson(RunAccepted)(
      { ...tracking, runId },
      {
        status: 202,
        headers: {
          location: `${RUN_STATUS_PATH}?${new URLSearchParams({ runId })}`,
          "preference-applied": "respond-async",
        },
      }
    ).pipe(Effect.orDie);
  }
  return HttpServerResponse.schemaJson(AskTracking)(tracking).pipe(
    Effect.orDie
  );
};

export const PublicRunsLive = HttpApiBuilder.group(
  PublicApi,
  "runs",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* RunStore;
      const asks = yield* Asks;
      const gated = yield* makeFeatureGate("assistant");
      return handlers
        .handle("create", ({ payload: { ask, agent }, headers }) =>
          gated(
            Effect.gen(function* () {
              const member = yield* CurrentMember;
              const ref = yield* askRefOf(ask);
              const tracking = trackingOf(
                yield* startAsk(member, ref, Option.some(agent))
              );
              return yield* createResponse(tracking, headers.prefer);
            })
          ).pipe(Effect.withSpan("PublicRuns.create"))
        )
        .handle("status", ({ urlParams: { runId } }) =>
          gated(
            Effect.gen(function* () {
              const member = yield* CurrentMember;
              const row = yield* store.find(member, runId).pipe(
                Effect.flatten,
                Effect.mapError(
                  () =>
                    new RunNotFound({
                      message: "No run with that id is yours.",
                    })
                )
              );
              const state = stateOf(row);
              return {
                runId,
                state,
                terminal: isFinal(state),
                updatedAt: row.updatedAt,
              };
            })
          ).pipe(Effect.withSpan("PublicRuns.status"))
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
        .handle(APPROVAL_OPERATIONS.create, ({ payload }) =>
          currentRun.pipe(
            Effect.map(runOf),
            Effect.flatMap((run) =>
              asks
                .createApproval(run, payload)
                .pipe(Effect.flatMap((id) => asks.approvalStatus(run, id)))
            ),
            Effect.map(({ askId, status }) => ({ askId, status })),
            Effect.withSpan("PublicRuns.createApproval")
          )
        )
        .handle(APPROVAL_OPERATIONS.status, ({ payload: { id } }) =>
          currentRun.pipe(
            Effect.map(runOf),
            Effect.flatMap((run) => asks.approvalStatus(run, id)),
            Effect.withSpan("PublicRuns.approvalStatus")
          )
        )
        .handle(APPROVAL_OPERATIONS.withdraw, ({ payload: { id } }) =>
          currentRun.pipe(
            Effect.map(runOf),
            Effect.flatMap((run) => asks.withdrawApproval(run, id)),
            Effect.as({}),
            Effect.withSpan("PublicRuns.withdrawApproval")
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
