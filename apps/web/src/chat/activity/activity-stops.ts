import type { ThreadsPage } from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { isConversationTab, unreadIds } from "@/chat/activity/activity-groups";
import { type OpenThread, unreadThreads } from "@/chat/activity/open-thread";
import type { ActivityList } from "@/chat/activity/use-activity-list";
import { threadDays } from "@/chat/messages/thread-rows";
import type { ChatView, ShownActivityTab } from "@/chat/view/chat-view";

export interface ActivityStop {
  readonly conversationId: ConversationId;
  readonly id: string;
  readonly view: Extract<ChatView, { kind: "activity" }>;
}

const conversationStop = (
  tab: ShownActivityTab,
  conversationId: ConversationId
): ActivityStop => ({
  conversationId,
  id: conversationId,
  view: { kind: "activity", tab, conversationId },
});

export const threadStop = (thread: OpenThread): ActivityStop => ({
  conversationId: thread.conversationId,
  id: thread.threadId,
  view: { kind: "activity", tab: "threads", ...thread },
});

/* What J / K step through: the sidebar's conversations, or its unread threads
   in the order the sidebar shows them. */
export const activityStops = ({
  list,
  now,
  page,
  tab,
  thread,
}: {
  readonly list: Pick<ActivityList, "openId" | "shown">;
  readonly now: Date;
  readonly page: ThreadsPage | null;
  readonly tab: ShownActivityTab;
  readonly thread: OpenThread | null;
}) => {
  if (isConversationTab(tab)) {
    return {
      open: list.openId === null ? null : conversationStop(tab, list.openId),
      stops: list.shown.map((row) =>
        conversationStop(tab, row.conversation.id)
      ),
      unread: unreadIds(list.shown),
    };
  }
  const stops =
    page === null
      ? []
      : threadDays(unreadThreads(page, thread), now).flatMap((day) =>
          day.items.map((row) => threadStop(row.thread))
        );
  return {
    open: thread === null ? null : threadStop(thread),
    stops,
    unread: stops.map((stop) => stop.conversationId),
  };
};
