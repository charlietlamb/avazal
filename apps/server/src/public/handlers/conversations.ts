import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicConversationsLive = HttpApiBuilder.group(
  PublicApi,
  "conversations",
  (handlers) => handlers
);
