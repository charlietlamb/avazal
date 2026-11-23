import type {
  RemoteMessagePage,
  RemoteMessageParams,
} from "@avazal/schema/chat/api/search";
import { Effect } from "effect";
import type { Writer } from "../writes/write-context";

export const providerMessageRead = (
  writer: Writer,
  params: RemoteMessageParams
): Effect.Effect<RemoteMessagePage> =>
  writer
    .run((chat) => {
      if (chat.lookupMessage === undefined) {
        return Effect.succeed({
          message: null,
          provider: "unavailable",
        } as const);
      }
      return chat.lookupMessage(params).pipe(
        Effect.map(
          (message): RemoteMessagePage => ({
            message:
              message === null
                ? null
                : {
                    ...message,
                    channelName: message.channelName ?? null,
                    url:
                      message.url ??
                      `https://app.slack.com/archives/${params.conversationId}/p${params.messageId.replace(".", "")}`,
                  },
            provider: "searched",
          })
        ),
        Effect.catchTags({
          RateLimited: () =>
            Effect.succeed({ message: null, provider: "busy" } as const),
          Transient: () =>
            Effect.succeed({ message: null, provider: "unavailable" } as const),
          ProviderUnavailable: () =>
            Effect.succeed({ message: null, provider: "unavailable" } as const),
        })
      );
    })
    .pipe(
      Effect.catchTag("Rejected", () =>
        Effect.succeed({ message: null, provider: "unavailable" } as const)
      ),
      Effect.withSpan("ChatSearch.remoteMessage")
    );
