import type { ActivityStop } from "@/chat/activity/activity-stops";
import { useMarkConversationRead } from "@/chat/messages/use-mark-conversation-read";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useReadStop() {
  const { workspaceId } = useChatDirectory();
  const markConversationRead = useMarkConversationRead();
  const messageActions = useMessageActions();
  return (stop: ActivityStop) => {
    if (workspaceId === null) {
      return;
    }
    if (stop.read === null) {
      markConversationRead({
        conversationId: stop.conversationId,
        workspaceId,
      });
    } else {
      messageActions?.actions.markRead(stop.read).catch(() => undefined);
    }
  };
}
