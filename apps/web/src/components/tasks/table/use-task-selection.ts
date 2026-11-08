import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Task, TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { taskItemOf, taskItemSearch } from "@/chat/surfaces/task-item";
import type { TaskPanePosition } from "@/components/tasks/pane/task-pane";
import { isTaskDone } from "@/tasks/task-done";

export function useTaskSelection(fileId: ExternalId) {
  const navigate = useNavigate();
  const shown = taskItemOf(useSearch({ strict: false }));
  const selected = shown?.fileId === fileId ? shown.itemId : null;
  const select = (itemId: ExternalId | null, replace = false) =>
    navigate({
      to: ".",
      search: taskItemSearch(itemId === null ? null : { fileId, itemId }),
      replace,
    });
  const paneOf = (
    source: TaskSource,
    ordered: readonly Task[],
    doneField: TaskField | undefined
  ) => {
    const task = source.tasks.find((entry) => entry.id === selected);
    if (task === undefined) {
      return null;
    }
    const index = ordered.indexOf(task);
    const completed = isTaskDone(task, doneField) ? " · Completed" : "";
    const position: TaskPanePosition =
      index < 0
        ? { first: true, label: source.title, last: true }
        : {
            first: index === 0,
            label: `Item ${index + 1} of ${ordered.length}${completed}`,
            last: index === ordered.length - 1,
          };
    return {
      task,
      position,
      onClose: () => select(null),
      onStep: (delta: number) => {
        const next = ordered[index + delta];
        if (next !== undefined) {
          select(next.id, true);
        }
      },
    };
  };
  return { paneOf, select, selected };
}
