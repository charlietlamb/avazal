import { Connections } from "@avazal/auth/connections/connections";
import {
  type ChatProviderShape,
  ChatProviders,
} from "@avazal/chat/ports/chat-provider";
import { ChatAccounts } from "@avazal/chat/repositories/accounts/chat-accounts";
import {
  type BotCredential,
  ChatBotGrants,
} from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { ChatDeletion } from "@avazal/chat/repositories/accounts/chat-deletion";
import type { ChatDisconnected } from "@avazal/schema/chat/api/workspaces";
import type { ChatAccountId } from "@avazal/schema/chat/ids";
import { Context, Effect, Layer, Option, type Redacted } from "effect";
import { ChatTokens } from "./chat-tokens";

export interface ChatDisconnectShape {
  readonly disconnect: (
    accountId: ChatAccountId
  ) => Effect.Effect<ChatDisconnected>;
}

export class ChatDisconnect extends Context.Tag(
  "@avazal/chat-sync/ChatDisconnect"
)<ChatDisconnect, ChatDisconnectShape>() {}

const revokeFailed = (subject: string) => (error: { readonly _tag: string }) =>
  Effect.logWarning(`chat ${subject} revoke failed`).pipe(
    Effect.annotateLogs({ reason: error._tag }),
    Effect.as(false)
  );

export const ChatDisconnectLive = Layer.effect(
  ChatDisconnect,
  Effect.gen(function* () {
    const providers = yield* ChatProviders;
    const accounts = yield* ChatAccounts;
    const tokens = yield* ChatTokens;
    const deletion = yield* ChatDeletion;
    const grants = yield* ChatBotGrants;
    const connections = yield* Connections;

    const revokeBot = (provider: ChatProviderShape, bot: BotCredential) =>
      connections
        .accessToken({
          userId: bot.userId,
          providerId: bot.providerId,
          accountId: bot.providerAccountId,
        })
        .pipe(
          Effect.flatMap(provider.revoke),
          Effect.as(true),
          Effect.catchTag("ConnectionNotFound", () => Effect.succeed(true)),
          Effect.catchAll(revokeFailed("bot token"))
        );

    const revokeUser = (
      provider: ChatProviderShape,
      token: Option.Option<Redacted.Redacted<string>>
    ) =>
      Option.match(token, {
        onNone: () => Effect.succeed(true),
        onSome: (value) => Effect.as(provider.revoke(value), true),
      });

    const revokeAtProvider = (accountId: ChatAccountId) =>
      Effect.gen(function* () {
        const bots = yield* grants.orphanedBy(accountId);
        const token = yield* tokens.accessToken(accountId).pipe(
          Effect.map(Option.some),
          Effect.catchTag("AuthRevoked", () => Effect.succeedNone)
        );
        if (Option.isNone(token) && bots.length === 0) {
          return true;
        }
        const providerId = yield* accounts.providerOf(accountId);
        if (Option.isNone(providerId)) {
          return true;
        }
        const provider = yield* providers.forProvider(providerId.value);
        if (provider.tokenless) {
          return true;
        }
        const revokedBots = yield* Effect.forEach(bots, (bot) =>
          revokeBot(provider, bot)
        );
        const revokedUser = yield* revokeUser(provider, token);
        return revokedUser && revokedBots.every(Boolean);
      }).pipe(Effect.catchAll(revokeFailed("token")));

    const disconnect = (accountId: ChatAccountId) =>
      Effect.gen(function* () {
        const providerAccessRevoked = yield* revokeAtProvider(accountId);
        yield* deletion.revokeAccount(accountId);
        return { providerAccessRevoked };
      }).pipe(
        Effect.withSpan("ChatDisconnect.disconnect"),
        Effect.annotateLogs({ accountId })
      );

    return ChatDisconnect.of({ disconnect });
  })
);
