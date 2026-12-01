import type { PublicEmoji } from "@avazal/schema/public/emoji";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { paginate } from "../page";

export const PublicEmojiLive = HttpApiBuilder.group(
  PublicApi,
  "emoji",
  (handlers) =>
    handlers.handle("list", ({ payload }) =>
      paginate(
        "emoji.list",
        payload,
        { key: (emoji: PublicEmoji) => [emoji.name], order: ["asc"] },
        (api) =>
          Effect.map(
            api.chatRead.emoji({ path: { workspaceId: payload.account } }),
            (found) =>
              found.map(
                (emoji): PublicEmoji => ({
                  id: emoji.name,
                  url: emoji.url,
                  source: "slack",
                  name: emoji.name,
                  aliasFor: emoji.aliasFor,
                })
              )
          )
      )
    )
);
