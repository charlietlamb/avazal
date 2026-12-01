import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicArtifactsLive = HttpApiBuilder.group(
  PublicApi,
  "artifacts",
  (handlers) => handlers
);
