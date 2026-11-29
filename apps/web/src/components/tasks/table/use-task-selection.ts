import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Task, TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { conversationPanel } from "@/chat/search/chat-search-patches";
import {
  type TaskItem,
  taskItemAt,
  taskItemOf,
  taskItemSearch,
} from "@/chat/surfaces/task-item";
import type { TaskPanePosition } from "@/components/tasks/pane/task-pane";
import { usePaneId } from "@/panes/pane-context";
import { panesOf } from "@/panes/pane-layout";
import { animateLayout } from "@/panes/pane-motion";
import {
  closePane,
  hasPaneGrid,
  openItemPane,
  paneLayout,
  useItemPane,
} from "@/panes/pane-store";
import { isTaskDone } from "@/tasks/task-done";

/* Paper 05: from the table an item opens in its own split pane, beside the
   card; inside that pane, stepping navigates it and closing closes it. Without
   a pane grid the item opens in the card's side pane as before. */
export function useTaskSelection(
  conversation: Conversation,
  fileId: ExternalId,
  pinned: ExternalId | null = null
) {
  const navigate = useNavigate();
  const router = useRouter();
  const paneId = usePaneId();
  const search = useSearch({ strict: false });
  const itemPane = useItemPane();
  const paned = taskItemOf({ item: itemPane });
  const idIn = (item: TaskItem | null) =>
    item?.fileId === fileId ? item.itemId : null;
  const opened = pinned ?? idIn(taskItemOf(search));
  const panel = conversationPanel(search);
  const docked =
    paneId !== null && !(panel.kind === "list" && panel.fileId === fileId);
  const selected = opened ?? (docked ? null : idIn(paned));
  const show = (itemId: ExternalId | null, replace: boolean) =>
    navigate({
      to: ".",
      search: taskItemSearch(itemId === null ? null : { fileId, itemId }),
      replace,
    });
  const select = (itemId: ExternalId | null) => {
    const patch = taskItemSearch(itemId === null ? null : { fileId, itemId });
    if (itemId === null && docked) {
      animateLayout(() => closePane(paneId));
      return;
    }
    if (itemId !== null && !docked && hasPaneGrid()) {
      const { href } = router.buildLocation({
        to: ".",
        search: (prev: object) => ({ ...patch(prev), panel: undefined }),
      } as Parameters<typeof router.buildLocation>[0]);
      const origin = document.activeElement;
      const open = () => openItemPane(href, origin);
      if (itemPane === null) {
        animateLayout(open);
      } else {
        open();
      }
      return;
    }
    show(itemId, false);
  };
  const follow = (itemId: ExternalId) => {
    if (opened !== null) {
      show(itemId, true);
    } else if (selected !== null) {
      select(itemId);
    }
  };
  const paneOf = (
    source: TaskSource,
    ordered: readonly Task[],
    doneField: TaskField | undefined
  ) => {
    const task = source.tasks.find((entry) => entry.id === opened);
    if (task === undefined) {
      return null;
    }
    const index = ordered.indexOf(task);
    const completed = isTaskDone(task, doneField) ? " · Completed" : "";
    const position: TaskPanePosition =
      index < 0
        ? { first: true, label: "Not in view", last: true }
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
          follow(next.id);
        }
      },
    };
  };
  const deleted = (itemId: ExternalId) => {
    const matching = panesOf(paneLayout()).filter((pane) => {
      const item = taskItemAt(new URL(pane.href, window.location.origin));
      return item?.fileId === fileId && item.itemId === itemId;
    });
    if (matching.length > 0) {
      animateLayout(() => {
        for (const pane of matching) {
          closePane(pane.id);
        }
      });
    }
    if (opened === itemId && !matching.some((pane) => pane.id === paneId)) {
      if (pinned === itemId) {
        navigate({
          to: "/chat",
          search: {
            workspace: conversation.workspaceId,
            conversation: conversation.id,
            panel: `list:${fileId}`,
          },
          replace: true,
        });
      } else {
        show(null, true);
      }
    }
  };
  return { deleted, follow, paneOf, select, selected };
}
