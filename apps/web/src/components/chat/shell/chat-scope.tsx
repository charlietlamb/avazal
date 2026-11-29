import type { ReactNode } from "react";
import type { MessageActions } from "@/chat/messages/message-mutations";
import {
  EMPTY_MESSAGE_UI,
  type MessageUi,
} from "@/chat/messages/message-ui-store";
import { ChatDisplayContext } from "@/chat/view/chat-display";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { MessageActionsProvider } from "@/components/chat/message/message-actions-context";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";
import { useStableCallbacks } from "@/lib/use-stable-callbacks";

export function ChatScope({
  actions,
  children,
  directory,
  messageUi = EMPTY_MESSAGE_UI,
}: {
  readonly actions: MessageActions;
  readonly children: ReactNode;
  readonly directory: ChatDirectory;
  readonly messageUi?: MessageUi;
}) {
  const { preferences } = useChatPreferences();
  const messageActions = useStableCallbacks(actions);
  return (
    <ChatDirectoryContext value={directory}>
      <ChatDisplayContext value={preferences}>
        <MessageActionsProvider actions={messageActions} initial={messageUi}>
          {children}
        </MessageActionsProvider>
      </ChatDisplayContext>
    </ChatDirectoryContext>
  );
}
