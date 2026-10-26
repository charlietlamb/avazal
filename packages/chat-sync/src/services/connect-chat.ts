import { ChatAccounts, ChatAccountsLive } from "@avazal/chat/chat-accounts";
import { ChatDeletionLive } from "@avazal/chat/chat-deletion";
import { ChatProviders } from "@avazal/chat/chat-provider";
import { type ChatAccountId, ChatProviderId } from "@avazal/schema/chat-ids";
import { Context, Data, Effect, Layer, Option, Schema } from "effect";
import { ChatDisconnect, ChatDisconnectLive } from "./chat-disconnect";
import { ChatJobs } from "./chat-jobs";
import { ChatTokens, makeChatTokens } from "./chat-tokens";

export interface LinkedChatAccount {
  readonly accountId: string;
  readonly id: string;
  readonly providerId: string;
  readonly scope?: string | null | undefined;
  readonly userId: string;
}

export class ChatWithoutOrganization extends Data.TaggedError(
  "ChatWithoutOrganization"
) {}

export interface ConnectChatShape {
  readonly onLinked: (
    account: LinkedChatAccount,
    organization: Effect.Effect<string | undefined>
  ) => Effect.Effect<ChatAccountId | undefined, ChatWithoutOrganization>;
  readonly onUnlinking: (authAccountId: string) => Effect.Effect<void>;
}

export class ConnectChat extends Context.Tag("@avazal/chat-sync/ConnectChat")<
  ConnectChat,
  ConnectChatShape
>() {}

const isProviderId = Schema.is(ChatProviderId);

export const ConnectChatLive = Layer.effect(
  ConnectChat,
  Effect.gen(function* () {
    const providers = yield* ChatProviders;
    const accounts = yield* ChatAccounts;
    const disconnects = yield* ChatDisconnect;
    const jobs = yield* ChatJobs;

    const onLinked = (
      account: LinkedChatAccount,
      organization: Effect.Effect<string | undefined>
    ) =>
      Effect.gen(function* () {
        const providerId = account.providerId;
        if (!isProviderId(providerId)) {
          return;
        }
        const provider = yield* providers
          .forProvider(providerId)
          .pipe(Effect.orElseSucceed(() => undefined));
        const identity = Option.flatMap(
          Option.fromNullable(provider),
          (found) => found.connectionOf(account.accountId)
        );
        if (Option.isNone(identity)) {
          yield* Effect.logWarning("chat link without identity");
          return;
        }
        const organizationId = yield* organization;
        if (!organizationId) {
          return yield* new ChatWithoutOrganization();
        }
        const workspaceId = yield* accounts.ensureWorkspace({
          organizationId,
          provider: providerId,
          externalId: identity.value.workspaceExternalId,
          name: identity.value.workspaceExternalId,
          domain: null,
          iconUrl: null,
          ownAppId: null,
          plan: null,
          status: "connecting",
        });
        const chatAccountId = yield* accounts.upsertAccount({
          organizationId,
          workspaceId,
          userId: account.userId,
          authAccountId: account.id,
          memberExternalId: identity.value.memberId,
          scope: account.scope ?? null,
          status: "active",
        });
        yield* jobs
          .enqueue({ _tag: "ChatWorkspaceSync", workspaceId })
          .pipe(Effect.ignoreLogged);
        return chatAccountId;
      }).pipe(
        Effect.withSpan("ConnectChat.onLinked"),
        Effect.annotateLogs({ authAccountId: account.id })
      );

    const onUnlinking = (authAccountId: string) =>
      Effect.flatMap(
        accounts.byAuthAccount(authAccountId),
        Option.match({
          onNone: () => Effect.void,
          onSome: disconnects.disconnect,
        })
      ).pipe(
        Effect.withSpan("ConnectChat.onUnlinking"),
        Effect.annotateLogs({ authAccountId })
      );

    return ConnectChat.of({ onLinked, onUnlinking });
  })
);

export const ChatConnectLive = ConnectChatLive.pipe(
  Layer.provideMerge(ChatDisconnectLive),
  Layer.provide(Layer.effect(ChatTokens, makeChatTokens)),
  Layer.provideMerge(Layer.mergeAll(ChatAccountsLive, ChatDeletionLive))
);
