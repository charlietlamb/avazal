import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicRunsLive = HttpApiBuilder.group(
  PublicApi,
  "runs",
  (handlers) => handlers
);
