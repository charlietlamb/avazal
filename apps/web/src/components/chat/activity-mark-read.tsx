import type { ActivityItem } from "@avazal/schema/chat-api";
import { isThreadReply } from "@/chat/activity-rows";
import { useMessageActions } from "@/components/chat/message-actions-context";
import { ROW_OUTLINE_BUTTON } from "@/components/chat/row-button-styles";

export function ActivityMarkRead({ item }: { readonly item: ActivityItem }) {
  const value = useMessageActions();
  const { message } = item;
  return (
    <button
      className={ROW_OUTLINE_BUTTON}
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
      type="button"
    >
      Mark as read
    </button>
  );
}
