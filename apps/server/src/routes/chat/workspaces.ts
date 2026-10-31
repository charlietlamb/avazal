import { Auth } from "@avazal/auth";
import { connectableChatProviders } from "@avazal/auth/chat-providers";
import { AuthConfig } from "@avazal/auth/config";
import { type AuthLink, ChatAccounts } from "@avazal/chat/chat-accounts";
import { ChatReads } from "@avazal/chat/chat-reads";
import { ChatAccountControl } from "@avazal/chat-sync/account-control";
import { ChatDisconnect } from "@avazal/chat-sync/chat-disconnect";
import type { HistoryDays } from "@avazal/schema/chat";
import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError, HttpServerRequest } from "@effect/platform";
import { Effect, Option } from "effect";

const connections = Effect.gen(function* () {
  return yield* (yield* ChatReads).workspaces(yield* CurrentMember);
});

const ownConnection = (matches: (connection: WorkspaceConnection) => boolean) =>
  Effect.flatMap(connections, (all) =>
    Option.match(Option.fromNullable(all.find(matches)), {
      onNone: () => Effect.fail(new HttpApiError.NotFound()),
      onSome: Effect.succeed,
    })
  );

const unlink = (link: Option.Option<AuthLink>) =>
  Effect.gen(function* () {
    if (Option.isNone(link)) {
      return;
    }
    const auth = yield* Auth;
    const request = yield* HttpServerRequest.HttpServerRequest;
    yield* Effect.tryPromise(() =>
      auth.api.unlinkAccount({
        headers: new Headers(request.headers),
        body: link.value,
      })
    ).pipe(
      Effect.catchAll((error) =>
        Effect.logError("chat auth account not unlinked").pipe(
          Effect.annotateLogs({ reason: String(error.error) })
        )
      )
    );
  });

export const listChatWorkspaces = () =>
  connections.pipe(Effect.withSpan("ChatWorkspacesApi.list"));

export const listChatProviders = () =>
  Effect.map(AuthConfig, (config) => ({
    connectable: connectableChatProviders(config),
  })).pipe(Effect.withSpan("ChatWorkspacesApi.providers"));

export const reimportChatWorkspace = ({
  path,
}: {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}) =>
  Effect.gen(function* () {
    yield* ownConnection(
      (connection) => connection.workspace.id === path.workspaceId
    );
    yield* (yield* ChatAccountControl)
      .reimport(path.workspaceId)
      .pipe(Effect.orDie);
  }).pipe(
    Effect.withSpan("ChatWorkspacesApi.reimport"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );

export const setChatHistory = ({
  path,
  payload,
}: {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
  readonly payload: { readonly historyDays: HistoryDays };
}) =>
  Effect.gen(function* () {
    yield* ownConnection(
      (connection) =>
        connection.workspace.id === path.workspaceId &&
        connection.account.status === "active"
    );
    yield* (yield* ChatAccountControl)
      .setHistoryDays(path.workspaceId, payload.historyDays)
      .pipe(Effect.orDie);
  }).pipe(
    Effect.withSpan("ChatWorkspacesApi.setHistory"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );

export const disconnectChatAccount = ({
  path,
}: {
  readonly path: { readonly accountId: ChatAccountId };
}) =>
  Effect.gen(function* () {
    yield* ownConnection(
      (connection) => connection.account.id === path.accountId
    );
    const link = yield* (yield* ChatAccounts).authLinkOf(path.accountId);
    const disconnected = yield* (yield* ChatDisconnect).disconnect(
      path.accountId
    );
    yield* unlink(link);
    return disconnected;
  }).pipe(
    Effect.withSpan("ChatWorkspacesApi.disconnect"),
    Effect.annotateLogs({ accountId: path.accountId })
  );
