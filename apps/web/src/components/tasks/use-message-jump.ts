import { parseSlackLink } from "@avazal/schema/slack-link";
import type { Task, TaskRef } from "@avazal/schema/tasks";
import { useNavigate } from "@tanstack/react-router";
import { type ChatSearchInput, validateChatSearch } from "@/chat/chat-view";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { rememberTodoPlace, todoReturn } from "@/tasks/todo-places";

export const TODO_SCROLLER = "todo-scroll";

const scrollTopOf = () =>
  document.querySelector(`[data-design="${TODO_SCROLLER}"] table`)?.scrollTop ??
  0;

export function useMessageJump() {
  const { conversations } = useChatDirectory();
  const { conversation, source, tab } = useTasks();
  const navigate = useNavigate();
  const targetOf = (ref: TaskRef) => {
    const link = parseSlackLink(ref.url);
    const found =
      link?.channel === null || link?.channel === undefined
        ? undefined
        : conversations.get(link.channel);
    return found === undefined || link?.message == null
      ? null
      : { conversation: found.id, message: link.message };
  };
  const unavailable = (ref: TaskRef) =>
    showTodoToast({
      action: {
        label: "Open in Slack",
        run: () => window.open(ref.url, "_blank", "noopener"),
      },
      id: "todo:message",
      title: "That message isn't available",
    });
  return (task: Task, ref: TaskRef, newTab: boolean) => {
    const target = targetOf(ref);
    if (target === null) {
      unavailable(ref);
      return;
    }
    const search = (prev: ChatSearchInput) =>
      validateChatSearch({ workspace: prev.workspace, ...target });
    if (newTab) {
      const params = new URLSearchParams(target);
      window.open(`/chat?${params.toString()}`, "_blank", "noopener");
      return;
    }
    rememberTodoPlace(source.ref.fileId, {
      itemId: task.id,
      scrollTop: scrollTopOf(),
      tabId: tab.id,
    });
    todoReturn.set({
      conversationId: conversation.id,
      fileId: source.ref.fileId,
      label:
        conversation.tabs.find((entry) => entry.fileId === source.ref.fileId)
          ?.label ?? source.title,
      target: target.conversation,
    });
    navigate({ to: ".", search }).catch(() => undefined);
  };
}
