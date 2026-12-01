import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicInboxLive = HttpApiBuilder.group(
  PublicApi,
  "inbox",
  (handlers) => handlers
);
