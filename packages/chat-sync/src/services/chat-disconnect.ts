import { ChatAccounts } from "@avazal/chat/chat-accounts";
import { ChatDeletion } from "@avazal/chat/chat-deletion";
import { ChatProviders } from "@avazal/chat/chat-provider";
import type { ChatAccountId } from "@avazal/schema/chat-ids";
import { Context, Effect, Layer, Option } from "effect";
import { ChatTokens } from "./chat-tokens";

export interface ChatDisconnectShape {
  readonly disconnect: (accountId: ChatAccountId) => Effect.Effect<void>;
}

export class ChatDisconnect extends Context.Tag(
  "@avazal/chat-sync/ChatDisconnect"
)<ChatDisconnect, ChatDisconnectShape>() {}

export const ChatDisconnectLive = Layer.effect(
  ChatDisconnect,
  Effect.gen(function* () {
    const providers = yield* ChatProviders;
    const accounts = yield* ChatAccounts;
    const tokens = yield* ChatTokens;
    const deletion = yield* ChatDeletion;

    const revokeAtProvider = (accountId: ChatAccountId) =>
      Effect.gen(function* () {
        const providerId = yield* accounts.providerOf(accountId);
        if (Option.isNone(providerId)) {
          return;
        }
        const provider = yield* providers.forProvider(providerId.value);
        if (provider.tokenless) {
          return;
        }
        const token = yield* tokens.accessToken(accountId);
        yield* provider.revoke(token);
      }).pipe(
        Effect.catchTag("AuthRevoked", () => Effect.void),
        Effect.catchAll((error) =>
          Effect.logWarning("chat token revoke failed").pipe(
            Effect.annotateLogs({ reason: error._tag })
          )
        )
      );

    const disconnect = (accountId: ChatAccountId) =>
      revokeAtProvider(accountId).pipe(
        Effect.zipRight(deletion.revokeAccount(accountId)),
        Effect.asVoid,
        Effect.withSpan("ChatDisconnect.disconnect"),
        Effect.annotateLogs({ accountId })
      );

    return ChatDisconnect.of({ disconnect });
  })
);
