import type { ActivityItem } from "@avazal/schema/chat-api";
import { isThreadReply } from "@/chat/activity-rows";
import { useMessageActions } from "@/components/chat/message-actions-context";

const ROW_BUTTON =
  "flex h-5.5 shrink-0 items-center rounded-item px-2 font-medium text-ink text-xs leading-4 shadow-line outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30";

export function ActivityMarkRead({ item }: { readonly item: ActivityItem }) {
  const value = useMessageActions();
  const { message } = item;
  return (
    <button
      className={ROW_BUTTON}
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
