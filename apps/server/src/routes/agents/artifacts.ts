import { Artifacts } from "@avazal/agents/services/artifacts";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import { artifactItemResponse } from "../../http/artifact-item";

export const AgentArtifactsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentArtifacts",
  (handlers) =>
    Effect.gen(function* () {
      const artifacts = yield* Artifacts;
      return handlers.handle("item", ({ path, urlParams }) =>
        Effect.flatMap(CurrentMember, (member) =>
          artifacts.body(member, path.artifactId, path.index)
        ).pipe(
          Effect.flatten,
          Effect.map((body) => artifactItemResponse(body, urlParams.download)),
          Effect.catchTag(
            "NoSuchElementException",
            () => new HttpApiError.NotFound()
          ),
          Effect.withSpan("AgentArtifactsApi.item"),
          Effect.annotateLogs(path)
        )
      );
    })
);
