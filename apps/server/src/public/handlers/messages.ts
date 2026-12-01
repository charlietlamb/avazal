import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicMessagesLive = HttpApiBuilder.group(
  PublicApi,
  "messages",
  (handlers) => handlers
);
