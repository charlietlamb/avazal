import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { messageProvider, sourceHint } from "../messages/route";
import { requireScope } from "../target";

export const PublicMessagesLive = HttpApiBuilder.group(
  PublicApi,
  "messages",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        Effect.flatMap(
          messageProvider([
            sourceHint(payload.source),
            payload.account,
            payload.conversation,
            payload.thread,
          ]),
          (provider) => provider.list(payload)
        )
      )
      .handle("get", ({ payload }) =>
        Effect.flatMap(messageProvider([payload.id]), (provider) =>
          provider.get(payload.id)
        )
      )
      .handle("create", ({ payload }) =>
        Effect.gen(function* () {
          const provider = yield* messageProvider([
            payload.conversation,
            payload.thread,
            payload.forward,
            payload.account,
            sourceHint(payload.to === undefined ? undefined : "gmail"),
          ]);
          if (provider.sends(payload)) {
            yield* requireScope("messages:send");
          }
          return yield* provider.create(payload);
        })
      )
      .handle("update", ({ payload }) =>
        Effect.flatMap(messageProvider([payload.id]), (provider) =>
          provider.update(payload)
        )
      )
      .handle("delete", ({ payload }) =>
        Effect.flatMap(messageProvider([payload.id]), (provider) =>
          provider.delete(payload.id)
        )
      )
      .handle("send", ({ payload }) =>
        Effect.flatMap(messageProvider([payload.id]), (provider) =>
          provider.send(payload)
        )
      )
);
