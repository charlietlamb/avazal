import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicNotificationsLive = HttpApiBuilder.group(
  PublicApi,
  "notifications",
  (handlers) => handlers
);
