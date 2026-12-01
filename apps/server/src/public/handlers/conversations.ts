import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { conversationProvider, sourceHint } from "../messages/route";

export const PublicConversationsLive = HttpApiBuilder.group(
  PublicApi,
  "conversations",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        Effect.flatMap(
          conversationProvider([sourceHint(payload.source), payload.account]),
          (provider) => provider.list(payload)
        )
      )
      .handle("get", ({ payload }) =>
        Effect.flatMap(conversationProvider([payload.id]), (provider) =>
          provider.get(payload.id)
        )
      )
      .handle("create", ({ payload }) =>
        Effect.flatMap(conversationProvider([payload.account]), (provider) =>
          provider.create(payload)
        )
      )
      .handle("update", ({ payload }) =>
        Effect.flatMap(conversationProvider([payload.id]), (provider) =>
          provider.update(payload)
        )
      )
);
