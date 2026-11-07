import type { Conversation } from "@avazal/schema/chat/chat";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Task, TaskRef } from "@avazal/schema/tasks/tasks";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { messagesQuery } from "@/chat/data/chat-queries";
import { validateChatSearch } from "@/chat/search/chat-search";
import type { ChatSearchInput } from "@/chat/view/chat-view";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { importLinkedMessage } from "@/tasks/links/linked-import";
import { linkedMessage } from "@/tasks/links/linked-message";
import { rememberTodoPlace, todoReturn } from "@/tasks/todo-places";

export const TODO_SCROLLER = "todo-scroll";

const scrollTopOf = () =>
  document.querySelector(`[data-design="${TODO_SCROLLER}"] table`)?.scrollTop ??
  0;

const storedAround = (
  queryClient: QueryClient,
  conversation: Conversation,
  messageId: ExternalId
) =>
  queryClient
    .fetchQuery({
      ...messagesQuery(conversation.workspaceId, conversation.id, messageId),
      staleTime: 0,
    })
    .then(
      (page) => page.messages.some((message) => message.id === messageId),
      () => false
    );

interface JumpTarget {
  readonly conversation: ConversationId;
  readonly message: ExternalId;
}

const PENDING_MS = 300;

export function useMessageJump() {
  const { conversations } = useChatDirectory();
  const { conversation, source, tab } = useTasks();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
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
  const open = (task: Task, target: JumpTarget, newTab: boolean) => {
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
        conversation.tabs
          .find((entry) => entry.fileId === source.ref.fileId)
          ?.label.trim() ||
        source.title.trim() ||
        "list",
      target: target.conversation,
    });
    navigate({ to: ".", search }).catch(() => undefined);
  };
  return (task: Task, ref: TaskRef, newTab: boolean) => {
    const { conversation: found, messageId } = linkedMessage(
      ref,
      conversations
    );
    if (found === undefined || messageId === null) {
      unavailable(ref);
      return;
    }
    const reachable = async () =>
      (await storedAround(queryClient, found, messageId)) ||
      ((await importLinkedMessage(found, messageId)) &&
        (await storedAround(queryClient, found, messageId)));
    const pending = setTimeout(
      () => showTodoToast({ id: "todo:message", title: "Opening message…" }),
      PENDING_MS
    );
    reachable()
      .then((stored) => {
        clearTimeout(pending);
        if (stored) {
          panelToasts.dismiss("todo:message");
          open(task, { conversation: found.id, message: messageId }, newTab);
          return;
        }
        unavailable(ref);
      })
      .catch(() => clearTimeout(pending));
  };
}
