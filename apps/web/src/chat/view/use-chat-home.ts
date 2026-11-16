import { useQuery } from "@tanstack/react-query";
import { sidebarQuery, workspacesQuery } from "@/chat/data/chat-queries";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { preferencesQuery } from "@/chat/saved/saved-queries";
import { chatHomeSearch } from "@/chat/view/chat-home";
import { selectConnection } from "@/chat/workspace/workspace-state";
import type { RailSpace } from "@/components/shell/rail/rail-spaces";

function useChatHomeSearch() {
  const channel =
    useQuery(preferencesQuery(useSavedBackend())).data?.homeChannel ?? null;
  const workspaces = useQuery(workspacesQuery);
  const workspaceId =
    channel === null
      ? null
      : (selectConnection(workspaces.data ?? [], undefined)?.workspace.id ??
        null);
  const sidebar = useQuery(sidebarQuery(workspaceId));
  return chatHomeSearch(channel, sidebar.data?.rows ?? []);
}

export function useSpaceSearch() {
  const chatHome = useChatHomeSearch();
  return (space: RailSpace) => (space === "chat" ? chatHome : undefined);
}
