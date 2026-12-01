import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicMeLive = HttpApiBuilder.group(
  PublicApi,
  "me",
  (handlers) => handlers
);
