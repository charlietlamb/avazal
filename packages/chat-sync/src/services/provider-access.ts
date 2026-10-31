import type { ChatChange } from "@avazal/chat/changes";
import { ChatAccounts } from "@avazal/chat/chat-accounts";
import {
  type ChatProviderShape,
  ChatProviders,
  type ChatSession,
} from "@avazal/chat/chat-provider";
import { type ApplyOptions, ChatStore } from "@avazal/chat/chat-store";
import type {
  ChatProviderError,
  ProviderUnavailable,
} from "@avazal/chat/errors";
import type { AuthRevoked } from "@avazal/google-sync/errors";
import type {
  ChatAccountId,
  ChatProviderId,
  ChatWorkspaceId,
} from "@avazal/schema/chat-ids";
import { Context, Effect, Layer, Option, Redacted } from "effect";
import { ChatTokens } from "./chat-tokens";
import type { SyncWorkspace } from "./sync-store";

export interface ProviderAccessShape {
  readonly apply: (
    workspaceId: ChatWorkspaceId,
    changes: readonly ChatChange[],
    options?: ApplyOptions
  ) => Effect.Effect<void>;
  readonly asAccount: <A>(
    workspace: SyncWorkspace,
    accountId: ChatAccountId,
    use: (
      session: ChatSession,
      provider: ChatProviderShape,
      token: Redacted.Redacted
    ) => Effect.Effect<A, ChatProviderError>
  ) => Effect.Effect<Option.Option<A>, SyncError>;
  readonly provider: (
    provider: ChatProviderId
  ) => Effect.Effect<ChatProviderShape, ProviderUnavailable>;
}

export type SyncError = Exclude<ChatProviderError, AuthRevoked>;

export class ProviderAccess extends Context.Tag(
  "@avazal/chat-sync/ProviderAccess"
)<ProviderAccess, ProviderAccessShape>() {}

export const ProviderAccessLive = Layer.effect(
  ProviderAccess,
  Effect.gen(function* () {
    const providers = yield* ChatProviders;
    const tokens = yield* ChatTokens;
    const store = yield* ChatStore;
    const accounts = yield* ChatAccounts;

    const provider = (id: ChatProviderId) => providers.forProvider(id);

    const asAccount = <A>(
      workspace: SyncWorkspace,
      accountId: ChatAccountId,
      use: (
        session: ChatSession,
        chatProvider: ChatProviderShape,
        token: Redacted.Redacted
      ) => Effect.Effect<A, ChatProviderError>
    ) =>
      Effect.gen(function* () {
        const chatProvider = yield* provider(workspace.provider);
        const token = chatProvider.tokenless
          ? Redacted.make("")
          : yield* tokens.accessToken(accountId);
        return Option.some(
          yield* use(chatProvider.session(token), chatProvider, token)
        );
      }).pipe(
        Effect.catchTag("AuthRevoked", () =>
          Effect.as(accounts.requireReconnect(accountId), Option.none<A>())
        ),
        Effect.annotateLogs({ workspaceId: workspace.id, accountId })
      );

    const apply = (
      workspaceId: ChatWorkspaceId,
      changes: readonly ChatChange[],
      options?: ApplyOptions
    ) =>
      changes.length === 0
        ? Effect.void
        : Effect.asVoid(store.apply(workspaceId, changes, options));

    return ProviderAccess.of({ apply, asAccount, provider });
  })
);
