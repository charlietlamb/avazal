import type { Conversation } from "@avazal/schema/chat/chat";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { messagesQuery } from "@/chat/data/chat-queries";
import { validateChatSearch } from "@/chat/search/chat-search";
import type { ChatSearchInput } from "@/chat/view/chat-view";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { importLinkedMessage } from "@/tasks/links/linked-import";
import { linkedMessage } from "@/tasks/links/linked-message";

export interface JumpTarget {
  readonly conversation: ConversationId;
  readonly message: ExternalId;
  readonly thread?: ExternalId;
}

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

const PENDING_MS = 300;

export function useJumpToMessage() {
  const { conversations } = useChatDirectory();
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
  const open = (
    target: JumpTarget,
    newTab: boolean,
    onLeave: (target: JumpTarget) => void
  ) => {
    if (newTab) {
      const params = new URLSearchParams({
        ...(workspace === undefined ? {} : { workspace }),
        ...target,
      });
      window.open(`/chat?${params.toString()}`, "_blank", "noopener");
      return;
    }
    onLeave(target);
    navigate({
      to: ".",
      search: (prev: ChatSearchInput) =>
        validateChatSearch({ workspace: prev.workspace, ...target }),
    }).catch(() => undefined);
  };
  return (
    ref: TaskRef,
    newTab: boolean,
    onLeave: (target: JumpTarget) => void = () => undefined
  ) => {
    const { conversation, messageId, threadId } = linkedMessage(
      ref,
      conversations
    );
    if (conversation === undefined || messageId === null) {
      unavailable(ref);
      return;
    }
    const anchor = threadId ?? messageId;
    const reachable = async () =>
      (await storedAround(queryClient, conversation, anchor)) ||
      ((await importLinkedMessage(conversation, anchor)) &&
        (await storedAround(queryClient, conversation, anchor)));
    const pending = setTimeout(
      () => showTodoToast({ id: "todo:message", title: "Opening message…" }),
      PENDING_MS
    );
    reachable()
      .then((stored) => {
        clearTimeout(pending);
        if (stored) {
          panelToasts.dismiss("todo:message");
          open(
            {
              conversation: conversation.id,
              message: anchor,
              ...(threadId === null ? {} : { thread: threadId }),
            },
            newTab,
            onLeave
          );
          return;
        }
        unavailable(ref);
      })
      .catch(() => clearTimeout(pending));
  };
}
