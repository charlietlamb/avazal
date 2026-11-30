import type { Task, TaskSource } from "@avazal/schema/tasks/tasks";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { type TaskSourceKey, tasksKey } from "@/tasks/api/tasks-queries";
import { useQuietMutation } from "@/tasks/api/use-quiet-mutation";
import { isArchived } from "@/tasks/views/list-views";

interface ArchiveVars {
  readonly archived: boolean;
  readonly id: WorkItemId;
  readonly itemId: string;
}

const toastId = (id: WorkItemId) => `tasks:archive:${id}`;

const slackMissed = (archived: boolean, error: unknown) => {
  const done = archived
    ? "Archived here, but not in Slack"
    : "Restored here, but not in Slack";
  return error instanceof Error && error.message !== ""
    ? `${done}: ${error.message}`
    : done;
};

const markArchived =
  ({ archived, id }: ArchiveVars) =>
  (source: TaskSource | undefined) =>
    source && {
      ...source,
      tasks: source.tasks.map((task) =>
        task.work?.id === id
          ? { ...task, archived, work: { ...task.work, archived } }
          : task
      ),
    };

export function useTaskArchive(key: TaskSourceKey, arm: () => void) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const queryKey = tasksKey(key);
  const mutation = useQuietMutation({
    meta: INLINE_ERRORS,
    ...optimisticMutation(queryClient, {
      run: async ({ archived, id, itemId }: ArchiveVars) => {
        const saved = await backend.setArchived(id, {
          archived,
          conversationId: key.conversationId,
        });
        if (key.workspaceId !== null) {
          await backend
            .setSlackArchived({
              workspaceId: key.workspaceId,
              fileId: key.fileId,
              itemId,
              archived,
            })
            .catch((error: unknown) =>
              showTodoToast({
                id: `${toastId(id)}:slack`,
                title: slackMissed(archived, error),
              })
            );
        }
        return saved;
      },
      patch: (vars) =>
        queryClient.setQueryData<TaskSource>(queryKey, markArchived(vars)),
      scope: () => [queryKey],
      settle: () => Promise.resolve(),
      failed: ({ archived, id }) =>
        showTodoToast({
          id: toastId(id),
          title: archived
            ? "Couldn't archive the item"
            : "Couldn't restore the item",
        }),
    }),
  });
  return (task: Task) => {
    const work = task.work;
    if (work === undefined) {
      return;
    }
    const archived = !isArchived(task);
    const set = (value: boolean) =>
      mutation.mutate({ archived: value, id: work.id, itemId: task.id });
    set(archived);
    arm();
    showTodoToast({
      action: { key: "Z", label: "Undo", run: () => set(!archived) },
      id: toastId(work.id),
      title: archived ? "Archived" : "Restored",
      undo: true,
    });
  };
}
