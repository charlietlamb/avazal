import type { Task, TaskRef } from "@avazal/schema/tasks";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { validateChatSearch } from "@/chat/chat-search";
import type { ChatSearchInput } from "@/chat/chat-view";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { linkedMessage } from "@/tasks/linked-message";
import { rememberTodoPlace, todoReturn } from "@/tasks/todo-places";

export const TODO_SCROLLER = "todo-scroll";

const scrollTopOf = () =>
  document.querySelector(`[data-design="${TODO_SCROLLER}"] table`)?.scrollTop ??
  0;

export function useMessageJump() {
  const { conversations } = useChatDirectory();
  const { conversation, source, tab } = useTasks();
  const navigate = useNavigate();
  const { workspace }: { readonly workspace?: string } = useSearch({
    strict: false,
  });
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
    const { conversation: found, messageId } = linkedMessage(
      ref,
      conversations
    );
    const target =
      found === undefined || messageId === null
        ? null
        : { conversation: found.id, message: messageId };
    if (target === null) {
      unavailable(ref);
      return;
    }
    const search = (prev: ChatSearchInput) =>
      validateChatSearch({ workspace: prev.workspace, ...target });
    if (newTab) {
      const params = new URLSearchParams({
        ...(workspace === undefined ? {} : { workspace }),
        ...target,
      });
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
