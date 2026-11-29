import type { Task } from "@avazal/schema/tasks/tasks";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useItemComments } from "@/components/tasks/comments/use-item-comments";
import { useTasks } from "@/components/tasks/tasks-context";

export function useTaskComments(task: Task) {
  const { source } = useTasks("source");
  const { workspaceId } = useChatDirectory();
  return useItemComments(
    {
      workspaceId,
      conversationId: source.ref.conversationId,
      fileId: source.ref.fileId,
    },
    task.id,
    source.capabilities.comments === "native"
  );
}
