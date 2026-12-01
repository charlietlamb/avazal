import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicCommentsLive = HttpApiBuilder.group(
  PublicApi,
  "comments",
  (handlers) => handlers
);
