import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { WorkspacePath } from "../../chat/api/chat";
import {
  ChatDisconnected,
  ChatProviders,
  ImportChatEmoji,
  WorkspaceConnection,
} from "../../chat/api/workspaces";
import { HistoryDays } from "../../chat/chat";
import {
  ImportSettings,
  SetChannelImport,
  SetImportMode,
} from "../../chat/connections/import-settings";
import { ChatAccountId, ChatWorkspaceId, ConversationId } from "../../chat/ids";
import { Authentication } from "../authentication";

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
    HttpApiEndpoint.post(
      "importEmoji",
      "/v1/chat/workspaces/:workspaceId/emoji"
    )
      .setPath(WorkspacePath)
      .setPayload(ImportChatEmoji)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.Conflict)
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
