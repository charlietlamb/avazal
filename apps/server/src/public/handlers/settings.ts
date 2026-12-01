import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicSettingsLive = HttpApiBuilder.group(
  PublicApi,
  "settings",
  (handlers) => handlers
);
