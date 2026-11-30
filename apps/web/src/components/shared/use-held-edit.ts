import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { replayHeldEdit } from "@/components/shared/pending-edit";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { type TaskSourceKey, tasksKey } from "@/tasks/api/tasks-queries";

export function useHeldEdit(key: TaskSourceKey) {
  const queryClient = useQueryClient();
  const { conversationId, fileId, workspaceId } = key;
  useEffect(() => {
    const queryKey = tasksKey({ conversationId, fileId, workspaceId });
    const replay = () => {
      replayHeldEdit(sessionStorage, fileId).then(
        (landed) => {
          if (landed) {
            queryClient.invalidateQueries({ queryKey }).catch(() => undefined);
          }
        },
        () =>
          showTodoToast({
            action: { label: "Retry", run: replay },
            duration: Number.POSITIVE_INFINITY,
            id: `held-edit:${fileId}`,
            title: "Couldn't save your change in Slack",
          })
      );
    };
    replay();
  }, [queryClient, conversationId, fileId, workspaceId]);
}
