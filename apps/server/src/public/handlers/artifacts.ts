import { RunStore } from "@avazal/agents/repositories/run-store";
import { Artifacts } from "@avazal/agents/services/artifacts";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { currentRun } from "../automations/run-grant";

export const PublicArtifactsLive = HttpApiBuilder.group(
  PublicApi,
  "artifacts",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* RunStore;
      const artifacts = yield* Artifacts;
      return handlers.handle("create", ({ payload }) =>
        currentRun.pipe(
          Effect.flatMap((grant) => store.row(grant.runId)),
          Effect.flatMap(Effect.orDie),
          Effect.flatMap((run) => artifacts.save(run, payload)),
          Effect.withSpan("PublicArtifacts.create")
        )
      );
    })
);
