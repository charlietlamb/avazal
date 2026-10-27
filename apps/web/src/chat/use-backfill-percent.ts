import { useQuery } from "@tanstack/react-query";
import { workspacesQuery } from "@/chat/chat-queries";
import { useChatDirectory } from "@/components/chat/chat-context";

const PERCENT = 100;

export function useBackfillPercent(): number | null {
  const { workspaceId } = useChatDirectory();
  const { data } = useQuery({
    ...workspacesQuery,
    select: (connections) => {
      const sync =
        connections.find(
          (connection) => connection.workspace.id === workspaceId
        )?.sync ?? null;
      return sync === null || sync.conversations === 0
        ? null
        : Math.round((sync.backfilled / sync.conversations) * PERCENT);
    },
  });
  return data ?? null;
}
