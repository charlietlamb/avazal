import { RunStore } from "@avazal/agents/repositories/run-store";
import { AmbientEffects } from "@avazal/ambient/services/ambient-effects";
import { Membership } from "@avazal/auth/membership/membership";
import type { OrganizationId, UserId } from "@avazal/schema/principal";
import type { RunGrant } from "@avazal/schema/public/runs";
import { Effect, Layer } from "effect";
import { AMBIENT_TOOLS } from "../ambient/ambient-tools";
import { RunTools, ToolFailed } from "./run-gate";

export const RunToolsLive = Layer.effect(
  RunTools,
  Effect.gen(function* () {
    const store = yield* RunStore;
    const membership = yield* Membership;
    const effects = yield* AmbientEffects;

    const requester = (grant: RunGrant) =>
      store.row(grant.runId).pipe(
        Effect.flatten,
        Effect.flatMap((row) =>
          membership.lookup(
            row.requesterUserId as UserId,
            grant.organizationId as OrganizationId
          )
        ),
        Effect.flatten
      );

    return RunTools.of({
      invoke: (grant, operation, input, stepId) => {
        const failed = (message: string) =>
          new ToolFailed({ tool: operation.name, message });
        const tool = AMBIENT_TOOLS.get(operation.name);
        if (tool === undefined) {
          return Effect.fail(failed(`${operation.name} can't run here yet.`));
        }
        return requester(grant).pipe(
          Effect.mapError(() =>
            failed("Nobody in this workspace owns the run.")
          ),
          Effect.flatMap((member) =>
            tool(effects)(member, input, {
              runId: grant.runId,
              stepKey: `${grant.runId}:${stepId}`,
            }).pipe(
              Effect.mapError((error) =>
                failed(
                  error._tag === "ParseError"
                    ? "The input doesn't match the tool's schema."
                    : error.message
                )
              )
            )
          ),
          Effect.withSpan("RunTools.invoke"),
          Effect.annotateLogs({ tool: operation.name, runId: grant.runId })
        );
      },
    });
  })
);
