import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicSharesLive = HttpApiBuilder.group(
  PublicApi,
  "shares",
  (handlers) => handlers
);
