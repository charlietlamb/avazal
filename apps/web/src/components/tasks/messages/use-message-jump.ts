import type { Task, TaskRef } from "@avazal/schema/tasks/tasks";
import { useJumpToMessage } from "@/components/tasks/messages/use-jump-to-message";
import { useTasks } from "@/components/tasks/tasks-context";
import { openOutside } from "@/lib/links/open-outside";
import { rememberTodoPlace, todoReturn } from "@/tasks/todo-places";

export const TODO_SCROLLER = "todo-scroll";

const scrollTopOf = () =>
  document.querySelector(`[data-design="${TODO_SCROLLER}"] table`)?.scrollTop ??
  0;

export function useMessageJump(allowSlackFallback = true) {
  const jump = useJumpToMessage(allowSlackFallback);
  const { conversation, source, tab } = useTasks();
  return (task: Task, ref: TaskRef, newTab: boolean) =>
    jump(ref, newTab, (target) => {
      rememberTodoPlace(source.ref.fileId, {
        itemId: task.id,
        scrollTop: scrollTopOf(),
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
}

export function useOpenRef(task: Task, allowSlackFallback = true) {
  const jump = useMessageJump(allowSlackFallback);
  return (ref: TaskRef, newTab: boolean) =>
    ref.kind === "message" ? jump(task, ref, newTab) : openOutside(ref.url);
}
