import type { ActivityStop } from "@/chat/activity/activity-stops";
import { useMarkConversationRead } from "@/chat/messages/use-mark-conversation-read";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

/* A thread stop reads that thread, not the channel it sits in. */
export function useReadStops() {
  const { workspaceId } = useChatDirectory();
  const markConversationRead = useMarkConversationRead();
  const messageActions = useMessageActions();
  return (stops: readonly ActivityStop[]) => {
    if (workspaceId === null) {
      return;
    }
    for (const stop of stops) {
      if (stop.read === null) {
        markConversationRead({
          conversationId: stop.conversationId,
          workspaceId,
        });
      } else {
        messageActions?.actions.markRead(stop.read).catch(() => undefined);
      }
    }
  };
}
