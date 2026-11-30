import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useQuery } from "@tanstack/react-query";
import { fetchPermalink } from "@/chat/api/provider-link-api";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { MessagePreviewSourceContext } from "@/components/tasks/messages/use-message-preview-source";
import { NewItemDialog } from "@/components/tasks/new-item/new-item-dialog";
import { useStore } from "@/lib/storage/external-store";
import {
  defaultList,
  lastList,
  messageTitle,
  todoLists,
} from "@/tasks/new-item/item-draft";

export function useItemList(message: ChatMessage | null) {
  const { capabilities, conversations } = useChatDirectory();
  const last = useStore(lastList);
  return capabilities?.lists === true && message !== null
    ? defaultList(
        todoLists(conversations.values()),
        message.conversationId,
        last
      )
    : null;
}

export function MessageItemDialog({
  message,
  onClose,
}: {
  readonly message: ChatMessage;
  readonly onClose: () => void;
}) {
  const list = useItemList(message);
  const link = useQuery({
    queryKey: ["chat", "permalink", message.conversationId, message.id],
    queryFn: () => fetchPermalink(message.conversationId, message.id),
    enabled: list !== null,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  if (list === null || link.isPending) {
    return null;
  }
  return (
    <MessagePreviewSourceContext value={message}>
      <NewItemDialog
        list={list}
        onClose={onClose}
        prefill={{
          title: messageTitle(message.content),
          message:
            typeof link.data === "string"
              ? { kind: "message", url: link.data, label: null }
              : null,
        }}
      />
    </MessagePreviewSourceContext>
  );
}
