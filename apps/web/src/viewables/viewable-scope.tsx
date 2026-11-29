import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { type ReactNode, useMemo, useState } from "react";
import { useChatData } from "@/chat/data/use-chat-data";
import { useMessageMutations } from "@/chat/messages/message-mutations";
import { useChatEvents } from "@/chat/realtime/use-chat-events";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatScope } from "@/components/chat/shell/chat-scope";
import { useChatDirectoryValue } from "@/components/chat/shell/use-chat-directory-value";

/* The chat directory a chat viewable's body reads, without the chat screen around it. */
export function ViewableScope({
  children,
  conversationId,
  workspaceId,
}: {
  readonly children: (conversation: Conversation) => ReactNode;
  readonly conversationId: ConversationId;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const view = useMemo<ChatView>(
    () => ({ kind: "conversation", conversationId, threadId: null }),
    [conversationId]
  );
  const [now] = useState(() => new Date());
  const data = useChatData(view, workspaceId);
  const directory = useChatDirectoryValue(data, now, true);
  useChatEvents(directory.workspaceId);
  const actions = useMessageMutations(directory.workspaceId, directory.me);
  const conversation =
    data.sidebar.data?.rows.find(
      (row) => row.conversation.id === conversationId
    )?.conversation ??
    data.messages.data?.conversation ??
    null;
  return (
    <ChatScope actions={actions} directory={directory}>
      {conversation === null ? null : children(conversation)}
    </ChatScope>
  );
}
