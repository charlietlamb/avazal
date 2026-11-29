import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ArtifactId } from "../../agents/runs/artifacts";
import { Authentication } from "../authentication";

const ARTIFACTS_PATH = "/v1/agents/artifacts";

export const artifactItemPath = (
  id: ArtifactId,
  index: number,
  download = false
) =>
  `${ARTIFACTS_PATH}/${encodeURIComponent(id)}/items/${index}${download ? "?download=1" : ""}`;

export class AgentArtifactsApi extends HttpApiGroup.make("agentArtifacts")
  .add(
    HttpApiEndpoint.get("item", `${ARTIFACTS_PATH}/:artifactId/items/:index`)
      .setPath(
        Schema.Struct({
          artifactId: ArtifactId,
          index: Schema.NumberFromString.pipe(
            Schema.int(),
            Schema.nonNegative()
          ),
        })
      )
      .setUrlParams(
        Schema.Struct({ download: Schema.optional(Schema.Literal("1")) })
      )
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
