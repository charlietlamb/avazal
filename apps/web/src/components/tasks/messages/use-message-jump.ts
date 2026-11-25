import type { Task, TaskRef } from "@avazal/schema/tasks/tasks";
import { use } from "react";
import { useJumpToMessage } from "@/components/tasks/messages/use-jump-to-message";
import { useTasksLatest } from "@/components/tasks/tasks-context";
import { openOutside } from "@/lib/links/open-outside";
import { TableScopeContext } from "@/tasks/cells/table-scope";
import { rememberTodoPlace, todoReturn } from "@/tasks/todo-places";

export const TODO_SCROLLER = "todo-scroll";

export function useMessageJump(allowSlackFallback = true) {
  const jump = useJumpToMessage(allowSlackFallback);
  const latest = useTasksLatest();
  const table = use(TableScopeContext);
  return (task: Task, ref: TaskRef, newTab: boolean) => {
    const owner =
      table?.current ??
      document.activeElement?.closest("table") ??
      document
        .querySelector(`tr[data-row="${CSS.escape(task.id)}"]`)
        ?.closest("table");
    jump(ref, newTab, (target) => {
      const { conversation, source, tab } = latest();
      rememberTodoPlace(source.ref.fileId, {
        itemId: task.id,
        scrollTop: owner?.scrollTop ?? 0,
        tabId: tab.id,
      });
      todoReturn.set({
        conversationId: conversation.id,
        fileId: source.ref.fileId,
        label:
          conversation.tabs
            .find((entry) => entry.fileId === source.ref.fileId)
            ?.label.trim() ||
          source.title.trim() ||
          "list",
        target: target.conversation,
      });
    });
  };
}

export function useOpenRef(task: Task, allowSlackFallback = true) {
  const jump = useMessageJump(allowSlackFallback);
  return (ref: TaskRef, newTab: boolean) =>
    ref.kind === "message" ? jump(task, ref, newTab) : openOutside(ref.url);
}
