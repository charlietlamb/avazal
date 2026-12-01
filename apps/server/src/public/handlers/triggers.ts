import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicTriggersLive = HttpApiBuilder.group(
  PublicApi,
  "triggers",
  (handlers) => handlers
);
