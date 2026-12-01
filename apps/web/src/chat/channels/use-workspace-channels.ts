import type { SidebarPage } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  type UseQueryResult,
  useQueries,
  useQuery,
} from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { allConversationsQuery } from "@/settings/slack-import/slack-import-queries";

const CHANNEL_KINDS = new Set(["channel", "private"]);

const NO_WORKSPACES: readonly ChatWorkspaceId[] = [];

const channelsOf = (sidebars: readonly UseQueryResult<SidebarPage>[]) => ({
  channels: sidebars
    .flatMap((sidebar) => sidebar.data?.rows ?? [])
    .map((row) => row.conversation)
    .filter((conversation) => CHANNEL_KINDS.has(conversation.kind)),
  loading: sidebars.some((sidebar) => sidebar.isPending),
});

export function useWorkspaceIds() {
  return (
    useQuery({
      ...workspacesQuery,
      select: (connections) => connections.map(({ workspace }) => workspace.id),
    }).data ?? NO_WORKSPACES
  );
}

export function useWorkspaceChannels() {
  return useQueries({
    queries: useWorkspaceIds().map((id) => allConversationsQuery(id)),
    combine: channelsOf,
  });
}
