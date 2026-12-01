import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicAccountsLive = HttpApiBuilder.group(
  PublicApi,
  "accounts",
  (handlers) => handlers
);
