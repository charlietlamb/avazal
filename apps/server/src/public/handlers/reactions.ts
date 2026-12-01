import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate } from "../delegate";
import type { InternalClient } from "../internal-api";
import { expectTarget, requireScope } from "../target";

type Path = Parameters<InternalClient["chatWrite"]["react"]>[0]["path"];

const reaction =
  (
    call: (
      api: InternalClient,
      path: Path
    ) => ReturnType<InternalClient["chatWrite"]["react"]>
  ) =>
  ({
    payload,
  }: {
    readonly payload: { readonly target: string; readonly emoji: string };
  }) =>
    Effect.flatMap(
      expectTarget(
        payload.target,
        ["ChatMessage"],
        "a chat message id chcv_…@<ts>"
      ),
      ({ conversationId, messageId }) =>
        Effect.zipRight(
          requireScope("messages:write"),
          delegate((api) =>
            Effect.asVoid(
              call(api, { conversationId, messageId, emoji: payload.emoji })
            )
          )
        )
    );

export const PublicReactionsLive = HttpApiBuilder.group(
  PublicApi,
  "reactions",
  (handlers) =>
    handlers
      .handle(
        "create",
        reaction((api, path) => api.chatWrite.react({ path }))
      )
      .handle(
        "delete",
        reaction((api, path) => api.chatWrite.unreact({ path }))
      )
);
