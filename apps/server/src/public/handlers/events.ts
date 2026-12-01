import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicEventsLive = HttpApiBuilder.group(
  PublicApi,
  "events",
  (handlers) => handlers
);
