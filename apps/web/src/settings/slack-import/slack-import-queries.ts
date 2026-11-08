import type { ImportSettings } from "@avazal/schema/chat/connections/import-settings";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { fetchSidebar } from "@/chat/api/chat-api";
import { fetchChannelDirectory } from "@/chat/api/directory-api";
import { fetchImportSettings } from "@/chat/api/workspace-api";
import { chatKeys } from "@/chat/data/chat-keys";

const IMPORT_POLL_MS = 5000;

export const importSettingsQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: chatKeys.importSettings(workspaceId),
    queryFn: workspaceId
      ? ({ signal }) => fetchImportSettings(workspaceId, signal)
      : skipToken,
    refetchInterval: (query) =>
      importing(query.state.data) ? IMPORT_POLL_MS : false,
  });

export const allConversationsQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: chatKeys.sidebarAll(workspaceId),
    queryFn: workspaceId
      ? ({ signal }) => fetchSidebar(workspaceId, signal, "all")
      : skipToken,
  });

export const unjoinedChannelsQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: chatKeys.importUnjoined(workspaceId),
    queryFn: workspaceId
      ? () => fetchChannelDirectory(workspaceId, "")
      : skipToken,
  });

const importing = (settings: ImportSettings | undefined) =>
  settings?.conversations.some(
    (row) =>
      (settings.mode === "all" || row.enabled) && row.history !== "complete"
  ) ?? false;
