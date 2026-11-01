import {
  ChatImportSettings,
  type ChatImportTargetMissing,
} from "@avazal/chat-sync/import-settings";
import { ChatImportSettingsStore } from "@avazal/chat-sync/import-settings-store";
import type { ImportMode } from "@avazal/schema/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { HttpApiError } from "@effect/platform";
import { Effect, Option } from "effect";
import { requirePermission } from "../../http/permit";
import { ownConnection } from "./own-connection";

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
    const settings = yield* (yield* ChatImportSettingsStore).settings(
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
