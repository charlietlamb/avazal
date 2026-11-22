import type { ExternalId } from "@avazal/schema/chat/ids";
import { useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasksLatest } from "@/components/tasks/tasks-context";
import { taskCommentsQuery } from "@/tasks/api/tasks-queries";

export function usePrefetchItem() {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const { workspaceId } = useChatDirectory();
  const latest = useTasksLatest();
  return (itemId: ExternalId) => {
    const { source } = latest();
    if (source.capabilities.comments !== "native") {
      return;
    }
    const key = {
      workspaceId,
      conversationId: source.ref.conversationId,
      fileId: source.ref.fileId,
    };
    queryClient
      .prefetchInfiniteQuery(taskCommentsQuery(backend, key, itemId))
      .catch(() => undefined);
  };
}
