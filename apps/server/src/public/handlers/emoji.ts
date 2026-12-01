import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicEmojiLive = HttpApiBuilder.group(
  PublicApi,
  "emoji",
  (handlers) => handlers
);
