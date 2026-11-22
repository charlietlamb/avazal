import { Asks } from "@avazal/agents/services/asks";
import { RunUndo } from "@avazal/agents/services/run-undo";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const AgentDecisionsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentDecisions",
  (handlers) =>
    Effect.gen(function* () {
      const asks = yield* Asks;
      const undo = yield* RunUndo;

      return handlers
        .handle("pending", () =>
          CurrentMember.pipe(
            Effect.flatMap(asks.pending),
            Effect.withSpan("AgentDecisionsApi.pending")
          )
        )
        .handle("decide", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            asks.decide(member, path.askId, payload)
          ).pipe(
            Effect.withSpan("AgentDecisionsApi.decide"),
            Effect.annotateLogs({ askId: path.askId })
          )
        )
        .handle("undoRun", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            undo.run(member, path.runId)
          ).pipe(
            Effect.withSpan("AgentDecisionsApi.undoRun"),
            Effect.annotateLogs({ runId: path.runId })
          )
        )
        .handle("undoStep", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            undo.step(member, path.runId, path.stepId)
          ).pipe(
            Effect.withSpan("AgentDecisionsApi.undoStep"),
            Effect.annotateLogs({ runId: path.runId, stepId: path.stepId })
          )
        );
    })
);
