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

export const ItemIndex = Schema.NumberFromString.pipe(
  Schema.int(),
  Schema.nonNegative()
);

export const ItemDownload = Schema.Struct({
  download: Schema.optional(Schema.Literal("1")),
});

export class AgentArtifactsApi extends HttpApiGroup.make("agentArtifacts")
  .add(
    HttpApiEndpoint.get("item", `${ARTIFACTS_PATH}/:artifactId/items/:index`)
      .setPath(Schema.Struct({ artifactId: ArtifactId, index: ItemIndex }))
      .setUrlParams(ItemDownload)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
