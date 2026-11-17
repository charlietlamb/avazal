import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { RequiredPermission } from "../../access/org-permissions";
import { Authentication } from "../../principal";
import { ChatAccount, HistoryDays, Workspace } from "../chat";
import {
  ImportSettings,
  SetChannelImport,
  SetImportMode,
} from "../connections/import-settings";
import {
  ChatAccountId,
  ChatProviderId,
  ChatWorkspaceId,
  ConversationId,
} from "../ids";
import { WorkspacePath } from "./chat";

export const SyncProgress = Schema.Struct({
  conversations: Schema.NonNegativeInt,
  backfilled: Schema.NonNegativeInt,
  complete: Schema.NonNegativeInt,
});

export const WorkspaceConnection = Schema.Struct({
  workspace: Workspace,
  account: ChatAccount,
  sync: Schema.NullOr(SyncProgress),
});
export type WorkspaceConnection = typeof WorkspaceConnection.Type;

export const ChatDisconnected = Schema.Struct({
  providerAccessRevoked: Schema.Boolean,
});
export type ChatDisconnected = typeof ChatDisconnected.Type;

export const ChatProviders = Schema.Struct({
  connectable: Schema.Array(ChatProviderId),
});
export type ChatProviders = typeof ChatProviders.Type;

export class ChatWorkspacesApi extends HttpApiGroup.make("chatWorkspaces")
  .add(
    HttpApiEndpoint.get("list", "/v1/chat/workspaces").addSuccess(
      Schema.Array(WorkspaceConnection)
    )
  )
  .add(
    HttpApiEndpoint.get("providers", "/v1/chat/providers").addSuccess(
      ChatProviders
    )
  )
  .add(
    HttpApiEndpoint.post(
      "reimport",
      "/v1/chat/workspaces/:workspaceId/reimport"
    )
      .annotate(RequiredPermission, { chatImport: ["manage"] })
      .setPath(WorkspacePath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put(
      "setHistory",
      "/v1/chat/workspaces/:workspaceId/history"
    )
      .setPath(WorkspacePath)
      .setPayload(Schema.Struct({ historyDays: HistoryDays }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "importSettings",
      "/v1/chat/workspaces/:workspaceId/import"
    )
      .annotate(RequiredPermission, { chatImport: ["manage"] })
      .setPath(WorkspacePath)
      .addSuccess(ImportSettings)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.put(
      "setImportMode",
      "/v1/chat/workspaces/:workspaceId/import"
    )
      .annotate(RequiredPermission, { chatImport: ["manage"] })
      .setPath(WorkspacePath)
      .setPayload(SetImportMode)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.put(
      "setChannelImport",
      "/v1/chat/workspaces/:workspaceId/import/:conversationId"
    )
      .annotate(RequiredPermission, { chatImport: ["manage"] })
      .setPath(
        Schema.Struct({
          workspaceId: ChatWorkspaceId,
          conversationId: ConversationId,
        })
      )
      .setPayload(SetChannelImport)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.del("disconnect", "/v1/chat/accounts/:accountId")
      .setPath(Schema.Struct({ accountId: ChatAccountId }))
      .addSuccess(ChatDisconnected)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
