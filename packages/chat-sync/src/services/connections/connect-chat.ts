import { ChatProviders } from "@avazal/chat/ports/chat-provider";
import type { ConnectionIdentity } from "@avazal/chat/ports/chat-provider-types";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "@avazal/chat/repositories/accounts/chat-accounts";
import {
  ChatBotGrants,
  ChatBotGrantsLive,
} from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { ChatDeletionLive } from "@avazal/chat/repositories/accounts/chat-deletion";
import { permits } from "@avazal/schema/access/org-permissions";
import { defaultImportMode } from "@avazal/schema/chat/chat";
import { type ChatAccountId, ChatProviderId } from "@avazal/schema/chat/ids";
import { Context, Data, Effect, Layer, Option, Schema } from "effect";
import {
  DisconnectCredentials,
  DisconnectCredentialsLive,
} from "../../repositories/disconnect-credentials";
import { ChatJobs } from "../chat-jobs";
import { ChatDisconnect, ChatDisconnectLive } from "./chat-disconnect";
import { ChatTokensLive } from "./chat-tokens";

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

export class ChatConnectAccountMismatch extends Data.TaggedError(
  "ChatConnectAccountMismatch"
) {}

export interface ConnectChatShape {
  readonly onLinked: (
    account: LinkedChatAccount,
    organization: Effect.Effect<string | undefined>
  ) => Effect.Effect<
    ChatAccountId | undefined,
    ChatWithoutOrganization | ChatConnectAccountMismatch
  >;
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
    const bots = yield* ChatBotGrants;
    const accounts = yield* ChatAccounts;
    const disconnects = yield* ChatDisconnect;
    const jobs = yield* ChatJobs;
    const credentials = yield* DisconnectCredentials;

    const linkBot = (
      account: LinkedChatAccount,
      organization: Effect.Effect<string | undefined>
    ) =>
      Effect.gen(function* () {
        const organizationId = yield* organization;
        if (!organizationId) {
          return yield* new ChatWithoutOrganization();
        }
        const identity = yield* providers.forProvider("slack").pipe(
          Effect.map((slack) => slack.connectionOf(account.accountId)),
          Effect.orElseSucceed(() => Option.none<ConnectionIdentity>())
        );
        if (Option.isNone(identity)) {
          return yield* new ChatConnectAccountMismatch();
        }
        const linked = yield* bots.link(
          {
            authAccountId: account.id,
            identity: identity.value,
            userId: account.userId,
          },
          organizationId
        );
        if (!linked) {
          return yield* new ChatConnectAccountMismatch();
        }
      });

    const onLinked = (
      account: LinkedChatAccount,
      organization: Effect.Effect<string | undefined>
    ) =>
      Effect.gen(function* () {
        const providerId = account.providerId;
        if (providerId === "slack-connect") {
          return yield* linkBot(account, organization);
        }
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
        const role = yield* accounts.organizationRole(
          account.userId,
          organizationId
        );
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
          importMode: defaultImportMode(
            permits(role, { chatImport: ["manage"] })
          ),
        });
        const chatAccountId = yield* accounts.upsertAccount({
          organizationId,
          workspaceId,
          userId: account.userId,
          authAccountId: account.id,
          memberExternalId: identity.value.memberId,
          scope: account.scope ?? null,
        });
        yield* jobs
          .enqueue({
            _tag: "ChatWorkspaceSync",
            workspaceId,
            accountId: chatAccountId,
          })
          .pipe(Effect.ignoreLogged);
        return chatAccountId;
      }).pipe(
        Effect.withSpan("ConnectChat.onLinked"),
        Effect.annotateLogs({ authAccountId: account.id })
      );

    const onUnlinking = (authAccountId: string) =>
      Effect.gen(function* () {
        yield* disconnects.unlinkCredential(authAccountId);
        yield* bots.remove(authAccountId);
        const accountIds = yield* credentials.linkedAccounts(authAccountId);
        yield* Effect.forEach(accountIds, disconnects.disconnect, {
          discard: true,
        });
      }).pipe(
        Effect.withSpan("ConnectChat.onUnlinking"),
        Effect.annotateLogs({ authAccountId })
      );

    return ConnectChat.of({ onLinked, onUnlinking });
  })
);

export const ChatConnectLive = ConnectChatLive.pipe(
  Layer.provideMerge(ChatDisconnectLive),
  Layer.provide(DisconnectCredentialsLive),
  Layer.provide(ChatTokensLive),
  Layer.provideMerge(
    Layer.mergeAll(ChatAccountsLive, ChatDeletionLive, ChatBotGrantsLive)
  )
);
