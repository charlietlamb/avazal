import type { ActivityItem } from "@avazal/schema/chat/api/read";
import { Button } from "@avazal/ui/components/buttons/button";
import { isThreadReply } from "@/chat/activity/activity-rows";
import { useMessageActions } from "@/components/chat/message/message-actions-context";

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
