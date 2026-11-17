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
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Context, Effect, Layer, Option, type Redacted } from "effect";
import { DisconnectCredentials } from "../../repositories/disconnect-credentials";
import { ChatTokens } from "./chat-tokens";

export interface ChatDisconnectShape {
  readonly deleteWorkspace: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<void>;
  readonly disconnect: (
    accountId: ChatAccountId
  ) => Effect.Effect<ChatDisconnected>;
  readonly unlinkCredential: (authAccountId: string) => Effect.Effect<void>;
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
    const credentials = yield* DisconnectCredentials;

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
        const revokedUser = yield* Effect.gen(function* () {
          if (yield* credentials.sharedUser(accountId)) {
            return true;
          }
          const token = yield* tokens.accessToken(accountId).pipe(
            Effect.map(Option.some),
            Effect.catchTag("AuthRevoked", () => Effect.succeedNone)
          );
          return yield* revokeUser(provider, token);
        }).pipe(Effect.catchAll(revokeFailed("user token")));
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

    const deleteWorkspace = (workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        const accountIds = yield* credentials.workspaceAccounts(workspaceId);
        yield* Effect.forEach(accountIds, disconnect, { discard: true });
        yield* deletion.deleteWorkspace(workspaceId);
      }).pipe(
        Effect.asVoid,
        Effect.withSpan("ChatDisconnect.deleteWorkspace"),
        Effect.annotateLogs({ workspaceId })
      );

    const unlinkCredential = (authAccountId: string) =>
      Effect.gen(function* () {
        const bot = yield* credentials.unlinkedToken(authAccountId);
        if (Option.isSome(bot)) {
          const provider = yield* providers.forProvider("slack");
          yield* connections
            .accessToken(bot.value)
            .pipe(Effect.flatMap(provider.revoke));
        }
      }).pipe(
        Effect.catchAll(revokeFailed("unlinked token")),
        Effect.asVoid,
        Effect.withSpan("ChatDisconnect.unlinkCredential"),
        Effect.annotateLogs({ authAccountId })
      );

    return ChatDisconnect.of({ disconnect, deleteWorkspace, unlinkCredential });
  })
);
