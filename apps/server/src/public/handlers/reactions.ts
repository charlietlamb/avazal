import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicReactionsLive = HttpApiBuilder.group(
  PublicApi,
  "reactions",
  (handlers) => handlers
);
