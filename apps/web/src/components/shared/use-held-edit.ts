import { toast } from "@avazal/ui/components/toast/show-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { replayHeldEdit } from "@/components/shared/pending-edit";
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
          toast.error({
            action: { label: "Retry", run: replay },
            id: `held-edit:${fileId}`,
            title: "Couldn't save your change in Slack",
          })
      );
    };
    replay();
  }, [queryClient, conversationId, fileId, workspaceId]);
}
