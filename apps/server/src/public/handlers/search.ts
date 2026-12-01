import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicSearchLive = HttpApiBuilder.group(
  PublicApi,
  "search",
  (handlers) => handlers
);
