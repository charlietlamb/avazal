import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Task, TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { taskItemOf, taskItemSearch } from "@/chat/surfaces/task-item";
import type { TaskPanePosition } from "@/components/tasks/pane/task-pane";
import { usePaneId } from "@/panes/pane-context";
import { animateLayout } from "@/panes/pane-motion";
import {
  closePane,
  hasPaneGrid,
  openItemPane,
  useItemPane,
} from "@/panes/pane-store";
import { isTaskDone } from "@/tasks/task-done";

/* Paper 05: from the table an item opens in its own split pane, beside the
   card; inside that pane, stepping navigates it and closing closes it. Without
   a pane grid the item opens in the card's side pane as before. */
export function useTaskSelection(fileId: ExternalId) {
  const navigate = useNavigate();
  const router = useRouter();
  const paneId = usePaneId();
  const search = useSearch({ strict: false });
  const shown = taskItemOf(search) ?? taskItemOf({ item: useItemPane() });
  const selected = shown?.fileId === fileId ? shown.itemId : null;
  const select = (itemId: ExternalId | null, replace = false) => {
    const patch = taskItemSearch(itemId === null ? null : { fileId, itemId });
    if (itemId === null && paneId !== null) {
      animateLayout(() => closePane(paneId));
      return;
    }
    if (itemId !== null && paneId === null && hasPaneGrid()) {
      const { href } = router.buildLocation({
        to: ".",
        search: patch,
      } as Parameters<typeof router.buildLocation>[0]);
      const origin = document.activeElement;
      animateLayout(() => openItemPane(href, origin));
      return;
    }
    navigate({ to: ".", search: patch, replace });
  };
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
        ? { first: true, label: "", last: true }
        : {
            first: index === 0,
            label: `${index + 1} of ${ordered.length}${completed}`,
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
