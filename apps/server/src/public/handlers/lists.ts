import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicListsLive = HttpApiBuilder.group(
  PublicApi,
  "lists",
  (handlers) => handlers
);
