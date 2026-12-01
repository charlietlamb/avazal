import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicDocumentsLive = HttpApiBuilder.group(
  PublicApi,
  "documents",
  (handlers) => handlers
);
