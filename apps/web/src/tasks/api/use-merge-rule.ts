import type { Task, TaskSource } from "@avazal/schema/tasks/tasks";
import type { WorkItem } from "@avazal/schema/tasks/work";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasksSelect } from "@/components/tasks/tasks-context";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { tasksKey } from "@/tasks/api/tasks-queries";
import { workDetailQuery } from "@/tasks/api/work-detail";

export function useMergeRule(work: WorkItem) {
  const ref = useTasksSelect((tasks) => tasks.source.ref);
  const { workspaceId } = useChatDirectory();
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const queryKey = tasksKey({ workspaceId, ...ref });
  return useMutation({
    meta: INLINE_ERRORS,
    mutationFn: ({
      id,
      enabled,
    }: {
      readonly id: WorkItem["id"];
      readonly enabled: boolean;
    }) =>
      backend.setMergeRule(id, { conversationId: ref.conversationId, enabled }),
    onSuccess: (mergeRule, { id }) => {
      const update = (task: Task) =>
        task.work?.id === id &&
        task.work.mergeRule.revision <= mergeRule.revision
          ? { ...task, work: { ...task.work, mergeRule } }
          : task;
      queryClient.setQueryData<TaskSource>(
        queryKey,
        (source) => source && { ...source, tasks: source.tasks.map(update) }
      );
      queryClient.setQueryData(
        workDetailQuery(id, ref.conversationId).queryKey,
        (detail) =>
          detail && detail.automation.revision <= mergeRule.revision
            ? { ...detail, automation: mergeRule, task: update(detail.task) }
            : detail
      );
    },
    scope: { id: work.id },
  });
}
