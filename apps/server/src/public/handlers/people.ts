import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicPeopleLive = HttpApiBuilder.group(
  PublicApi,
  "people",
  (handlers) => handlers
);
