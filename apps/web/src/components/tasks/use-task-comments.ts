import type { Task } from "@avazal/schema/tasks";
import { useQuery } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { useCommentOnTask } from "@/tasks/task-comment-mutations";
import { taskCommentsQuery } from "@/tasks/tasks-queries";

export function useTaskComments(task: Task) {
  const { source } = useTasks();
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const key = {
    workspaceId,
    conversationId: source.ref.conversationId,
    fileId: source.ref.fileId,
  };
  const native = source.capabilities.comments === "native";
  const query = useQuery({
    ...taskCommentsQuery(backend, key, task.id),
    enabled: native,
  });
  const post = useCommentOnTask(
    key,
    task.id,
    capabilities?.linkOut?.label ?? "The chat service"
  );
  return {
    comments: query.data ?? null,
    failed: query.isError && query.data === undefined,
    loading: native && query.data === undefined && !query.isError,
    native,
    post,
  };
}
