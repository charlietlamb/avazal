import type { Conversation } from "@avazal/schema/chat/chat";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { messagesQuery, repliesQuery } from "@/chat/data/chat-queries";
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

const threadRootOf = (
  queryClient: QueryClient,
  conversation: Conversation,
  messageId: ExternalId
) =>
  queryClient
    .fetchQuery(
      repliesQuery(conversation.workspaceId, conversation.id, messageId)
    )
    .then(
      (page) => page.root.thread?.rootId ?? messageId,
      () => null
    );

const PENDING_MS = 300;

export function useJumpToMessage(allowSlackFallback = true) {
  const { conversations } = useChatDirectory();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { workspace }: { readonly workspace?: string } = useSearch({
    strict: false,
  });
  const unavailable = (ref: TaskRef) =>
    showTodoToast({
      ...(allowSlackFallback
        ? {
            action: {
              label: "Open in Slack",
              run: () => window.open(ref.url, "_blank", "noopener"),
            },
          }
        : {}),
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
      window.open(
        `${WORKSPACE_PATHS.chat}?${params.toString()}`,
        "_blank",
        "noopener"
      );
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
    const linked = threadId ?? messageId;
    const located = async () => {
      const root = await threadRootOf(queryClient, conversation, linked);
      return root !== null &&
        (await storedAround(queryClient, conversation, root))
        ? root
        : null;
    };
    const reachable = async () =>
      (await located()) ??
      ((await importLinkedMessage(conversation, linked)) ? located() : null);
    const pending = setTimeout(
      () => showTodoToast({ id: "todo:message", title: "Opening message…" }),
      PENDING_MS
    );
    reachable()
      .then((anchor) => {
        clearTimeout(pending);
        if (anchor !== null) {
          panelToasts.dismiss("todo:message");
          open(
            {
              conversation: conversation.id,
              message: anchor,
              ...(anchor === messageId ? {} : { thread: anchor }),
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
