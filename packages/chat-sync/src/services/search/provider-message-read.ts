import type {
  RemoteMessagePage,
  RemoteMessageParams,
} from "@avazal/schema/chat/api/search";
import { slackConversationUrl } from "@avazal/search/text/slack";
import { Effect } from "effect";
import type { Writer } from "../writes/write-context";
import { providerMessageMembers } from "./provider-message-members";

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
        Effect.flatMap((message) =>
          Effect.gen(function* () {
            const members = yield* providerMessageMembers(
              chat,
              params.workspaceId,
              [message?.authorId ?? null]
            );
            return {
              message:
                message === null
                  ? null
                  : {
                      ...message,
                      channelName: message.channelName ?? null,
                      url:
                        message.url ??
                        slackConversationUrl(
                          "app",
                          params.conversationId,
                          params.messageId
                        ),
                    },
              members,
              provider: "searched",
            } satisfies RemoteMessagePage;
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
