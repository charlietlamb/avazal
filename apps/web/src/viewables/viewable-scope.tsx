import type { Conversation } from "@avazal/schema/chat/chat";
import { type ReactNode, useMemo, useState } from "react";
import { useChatData } from "@/chat/data/use-chat-data";
import { useMessageMutations } from "@/chat/messages/message-mutations";
import { useChatEvents } from "@/chat/realtime/use-chat-events";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatScope } from "@/components/chat/shell/chat-scope";
import { useChatDirectoryValue } from "@/components/chat/shell/use-chat-directory-value";
import type { Viewable } from "@/viewables/viewables";

/* The chat directory a viewable's body reads, without the chat screen around it. */
export function ViewableScope({
  children,
  viewable,
}: {
  readonly children: (conversation: Conversation) => ReactNode;
  readonly viewable: Viewable;
}) {
  const view = useMemo<ChatView>(
    () => ({
      kind: "conversation",
      conversationId: viewable.conversationId,
      threadId: null,
    }),
    [viewable.conversationId]
  );
  const [now] = useState(() => new Date());
  const data = useChatData(view, viewable.workspaceId);
  const directory = useChatDirectoryValue(data, now, true);
  const workspaceId = directory.workspaceId;
  useChatEvents(workspaceId);
  const actions = useMessageMutations(workspaceId, directory.me);
  const conversation =
    data.sidebar.data?.rows.find(
      (row) => row.conversation.id === viewable.conversationId
    )?.conversation ??
    data.messages.data?.conversation ??
    null;
  return (
    <ChatScope actions={actions} directory={directory}>
      {conversation === null ? null : children(conversation)}
    </ChatScope>
  );
}
