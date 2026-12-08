import {
  ChatDisconnected,
  type ImportChatEmoji,
} from "@avazal/schema/chat/api/workspaces";
import type { HistoryDays, ImportMode } from "@avazal/schema/chat/chat";
import { ImportSettings } from "@avazal/schema/chat/connections/import-settings";
import type {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
} from "@avazal/schema/chat/ids";
import { SidebarEdit } from "@avazal/schema/chat/sidebar/edits";
import {
  SidebarImported,
  SidebarSection,
} from "@avazal/schema/chat/sidebar/sections";
import { Schema } from "effect";
import { workspacePath } from "@/chat/api/chat-http";
import { jsonBody, request, requestJson } from "@/lib/network/api";

export const disconnectChatAccount = async (accountId: ChatAccountId) => {
  const response = await request(`/v1/chat/accounts/${accountId}`, {
    method: "DELETE",
  });
  return Schema.decodeUnknownSync(ChatDisconnected)(await response.json());
};

export const setChatHistory = async ({
  workspaceId,
  historyDays,
}: {
  readonly workspaceId: ChatWorkspaceId;
  readonly historyDays: HistoryDays;
}) => {
  await request(
    `${workspacePath(workspaceId)}/history`,
    jsonBody("PUT", { historyDays })
  );
};

export const fetchImportSettings = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal
) =>
  requestJson(ImportSettings, `${workspacePath(workspaceId)}/import`, {
    signal,
  });

export const setImportMode = async (
  workspaceId: ChatWorkspaceId,
  mode: ImportMode
) => {
  await request(
    `${workspacePath(workspaceId)}/import`,
    jsonBody("PUT", { mode })
  );
};

export const setChannelImport = async (
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  enabled: boolean
) => {
  await request(
    `${workspacePath(workspaceId)}/import/${conversationId}`,
    jsonBody("PUT", { enabled })
  );
};

export const resetSidebarSections = async (workspaceId: ChatWorkspaceId) =>
  requestJson(
    SidebarImported,
    `${workspacePath(workspaceId)}/sidebar-import/reset`,
    {
      method: "POST",
    }
  );

export const editSidebarSections = async (
  workspaceId: ChatWorkspaceId,
  edit: SidebarEdit
) =>
  requestJson(
    Schema.Array(SidebarSection),
    `${workspacePath(workspaceId)}/sidebar-sections`,
    jsonBody("PATCH", Schema.encodeSync(SidebarEdit)(edit))
  );

export const importChatEmoji = async ({
  workspaceId,
  emoji,
}: {
  readonly workspaceId: ChatWorkspaceId;
  readonly emoji: ImportChatEmoji;
}) => {
  await request(`${workspacePath(workspaceId)}/emoji`, jsonBody("POST", emoji));
};
