import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicAsksLive = HttpApiBuilder.group(
  PublicApi,
  "asks",
  (handlers) => handlers
);
