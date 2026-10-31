import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { ImportSettings } from "@avazal/schema/chat-import-settings";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { fetchSidebar } from "@/chat/chat-api";
import { fetchChannelDirectory } from "@/chat/directory-api";
import { fetchImportSettings } from "@/chat/workspace-api";

const IMPORT_POLL_MS = 5000;

export const importSettingsQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: ["chat", workspaceId, "import-settings"],
    queryFn: workspaceId
      ? ({ signal }) => fetchImportSettings(workspaceId, signal)
      : skipToken,
    refetchInterval: (query) =>
      importing(query.state.data) ? IMPORT_POLL_MS : false,
  });

export const allConversationsQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: ["chat", workspaceId, "sidebar-all"],
    queryFn: workspaceId
      ? ({ signal }) => fetchSidebar(workspaceId, signal, "all")
      : skipToken,
  });

export const unjoinedChannelsQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: ["chat", workspaceId, "import-unjoined"],
    queryFn: workspaceId
      ? () => fetchChannelDirectory(workspaceId, "")
      : skipToken,
  });

const importing = (settings: ImportSettings | undefined) =>
  settings?.conversations.some(
    (row) =>
      (settings.mode === "all" || row.enabled) && row.history !== "complete"
  ) ?? false;
