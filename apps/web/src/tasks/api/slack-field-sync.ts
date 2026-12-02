import type { TaskField } from "@avazal/schema/tasks/tasks";
import { useQueryClient } from "@tanstack/react-query";
import { showTodoProgress, showTodoToast } from "@/components/tasks/todo-toast";
import type { fieldWrites } from "@/tasks/api/field-writes";
import { taskSourceCache } from "@/tasks/api/tasks-mutations";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";

type Sync = ReturnType<typeof fieldWrites>["sync"];

export interface FieldSyncStart {
  readonly field: TaskField;
  readonly slackView: string | null;
  readonly values: number;
}

export function useSlackFieldSync(key: TaskSourceKey, sync: Sync) {
  const cache = taskSourceCache(useQueryClient(), key);
  const run = async (
    { field, slackView, values }: FieldSyncStart,
    knownColumn?: string
  ) => {
    const id = `todo:field:${field.id}`;
    let columnId = knownColumn;
    const retry = (from: TaskField) => ({
      label: "Retry",
      run: () => {
        run({ field: from, slackView, values }, columnId).catch(
          () => undefined
        );
      },
    });
    const progress = (done: number, total: number) =>
      showTodoProgress({
        done,
        id,
        title: `Copying ${field.name} to Slack`,
        total,
      });
    progress(field.sync?.done ?? 0, field.sync?.total ?? values);
    try {
      const saved = await sync(
        field,
        slackView,
        {
          column: (created) => {
            columnId = created;
          },
          progress: (at) => progress(at.sync?.done ?? 0, at.sync?.total ?? 0),
        },
        columnId
      );
      cache.reconcile();
      if (saved.sync === null) {
        showTodoToast({ id, title: `Synced ${field.name} to Slack` });
        return;
      }
      showTodoToast({
        action: retry(saved),
        duration: Number.POSITIVE_INFINITY,
        id,
        title: `${saved.sync.total - saved.sync.done} of ${saved.sync.total} values didn't reach Slack`,
      });
    } catch {
      cache.reconcile();
      showTodoToast({
        action: retry(field),
        duration: Number.POSITIVE_INFINITY,
        id,
        title: `Couldn't sync ${field.name} to Slack`,
      });
    }
  };
  return run;
}
