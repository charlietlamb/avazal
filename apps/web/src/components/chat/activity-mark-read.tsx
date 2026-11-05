import type { ActivityItem } from "@avazal/schema/chat-read-api";
import { Button } from "@avazal/ui/components/button";
import { isThreadReply } from "@/chat/activity-rows";
import { useMessageActions } from "@/components/chat/message-actions-context";

export function ActivityMarkRead({ item }: { readonly item: ActivityItem }) {
  const value = useMessageActions();
  const { message } = item;
  return (
    <Button
      onClick={() =>
        value?.actions.markRead({
          conversationId: message.conversationId,
          messageId: message.id,
          threadRootId:
            isThreadReply(item) && message.thread !== null
              ? message.thread.rootId
              : null,
        })
      }
      size="compact-xs"
      variant="hairline"
    >
      Mark as read
    </Button>
  );
}
