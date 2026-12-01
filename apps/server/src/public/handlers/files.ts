import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicFilesLive = HttpApiBuilder.group(
  PublicApi,
  "files",
  (handlers) => handlers
);
