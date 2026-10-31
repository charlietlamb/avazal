import { Auth } from "@avazal/auth";
import { connectableChatProviders } from "@avazal/auth/chat-providers";
import { AuthConfig } from "@avazal/auth/config";
import { type AuthLink, ChatAccounts } from "@avazal/chat/chat-accounts";
import { ChatReads } from "@avazal/chat/chat-reads";
import { ChatAccountControl } from "@avazal/chat-sync/account-control";
import { ChatDisconnect } from "@avazal/chat-sync/chat-disconnect";
import {
  ChatImportSettings,
  type ChatImportTargetMissing,
} from "@avazal/chat-sync/import-settings";
import type { HistoryDays, ImportMode } from "@avazal/schema/chat";
import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import type {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
} from "@avazal/schema/chat-ids";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError, HttpServerRequest } from "@effect/platform";
import { Effect, Option } from "effect";
import { requirePermission } from "../../http/permit";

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

const manageImport = (workspaceId: ChatWorkspaceId) =>
  Effect.zipRight(
    requirePermission({ chatImport: ["manage"] }),
    ownConnection((connection) => connection.workspace.id === workspaceId)
  );

const notFound = <A, R>(effect: Effect.Effect<A, ChatImportTargetMissing, R>) =>
  effect.pipe(
    Effect.catchTag("ChatImportTargetMissing", () =>
      Effect.fail(new HttpApiError.NotFound())
    )
  );

export const chatImportSettings = ({
  path,
}: {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}) =>
  Effect.gen(function* () {
    const connection = yield* manageImport(path.workspaceId);
    const settings = yield* (yield* ChatImportSettings).settings(
      path.workspaceId,
      connection.account.id
    );
    return yield* Option.match(settings, {
      onNone: () => Effect.fail(new HttpApiError.NotFound()),
      onSome: Effect.succeed,
    });
  }).pipe(
    Effect.withSpan("ChatWorkspacesApi.importSettings"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );

export const setChatImportMode = ({
  path,
  payload,
}: {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
  readonly payload: { readonly mode: ImportMode };
}) =>
  Effect.gen(function* () {
    yield* manageImport(path.workspaceId);
    yield* (yield* ChatImportSettings)
      .setMode(path.workspaceId, payload.mode)
      .pipe(notFound);
  }).pipe(
    Effect.withSpan("ChatWorkspacesApi.setImportMode"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );

export const setChatChannelImport = ({
  path,
  payload,
}: {
  readonly path: {
    readonly workspaceId: ChatWorkspaceId;
    readonly conversationId: ConversationId;
  };
  readonly payload: { readonly enabled: boolean };
}) =>
  Effect.gen(function* () {
    const connection = yield* manageImport(path.workspaceId);
    yield* (yield* ChatImportSettings)
      .setChannel(
        path.workspaceId,
        path.conversationId,
        payload.enabled,
        connection.account.id
      )
      .pipe(notFound);
  }).pipe(
    Effect.withSpan("ChatWorkspacesApi.setChannelImport"),
    Effect.annotateLogs({
      workspaceId: path.workspaceId,
      conversationId: path.conversationId,
    })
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
