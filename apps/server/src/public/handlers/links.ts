import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicLinksLive = HttpApiBuilder.group(
  PublicApi,
  "links",
  (handlers) => handlers
);
