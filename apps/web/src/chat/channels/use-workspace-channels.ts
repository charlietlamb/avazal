import { useQuery } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { allConversationsQuery } from "@/settings/slack-import/slack-import-queries";

const CHANNEL_KINDS = new Set(["channel", "private"]);

export function useWorkspaceChannels() {
  const workspaces = useQuery(workspacesQuery);
  const workspaceId = workspaces.data?.[0]?.workspace.id ?? null;
  const sidebar = useQuery(allConversationsQuery(workspaceId));
  return {
    channels: (sidebar.data?.rows ?? [])
      .map((row) => row.conversation)
      .filter((conversation) => CHANNEL_KINDS.has(conversation.kind)),
    loading: sidebar.isPending && workspaceId !== null,
    workspaceId,
  };
}
