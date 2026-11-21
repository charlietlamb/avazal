import type { ThreadsPage } from "@avazal/schema/chat/api/read";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { isConversationTab, unreadIds } from "@/chat/activity/activity-groups";
import type { OpenThread } from "@/chat/activity/open-thread";
import type { ActivityList } from "@/chat/activity/use-activity-list";
import { threadDays } from "@/chat/messages/thread-rows";
import type { ReadTarget } from "@/chat/messages/use-read-mutation";
import type { ChatView, ShownActivityTab } from "@/chat/view/chat-view";

export interface ActivityStop {
  readonly conversationId: ConversationId;
  readonly id: string;
  /* The thread reply to read up to; null reads the whole conversation. */
  readonly read: ReadTarget | null;
  readonly view: Extract<ChatView, { kind: "activity" }>;
}

export interface ActivityStops {
  readonly open: ActivityStop | null;
  readonly stops: readonly ActivityStop[];
  readonly unread: readonly ActivityStop[];
}

const conversationStop = (
  tab: ShownActivityTab,
  conversationId: ConversationId
): ActivityStop => ({
  conversationId,
  id: conversationId,
  read: null,
  view: { kind: "activity", tab, conversationId },
});

export const threadView = (thread: OpenThread): ActivityStop["view"] => ({
  kind: "activity",
  tab: "threads",
  ...thread,
});

const threadStop = (thread: OpenThread, latest: ExternalId): ActivityStop => ({
  conversationId: thread.conversationId,
  id: thread.threadId,
  read: {
    conversationId: thread.conversationId,
    messageId: latest,
    threadRootId: thread.threadId,
  },
  view: threadView(thread),
});

const conversationStops = (
  tab: ShownActivityTab,
  list: Pick<ActivityList, "groups" | "openId" | "shown">
): ActivityStops => {
  const stops = list.shown.map((row) =>
    conversationStop(tab, row.conversation.id)
  );
  const unread = unreadIds(list.groups.flatMap((group) => group.rows));
  return {
    open: list.openId === null ? null : conversationStop(tab, list.openId),
    stops,
    unread: unread.map((id) => conversationStop(tab, id)),
  };
};

/* What J / K step through and what mark read covers: the sidebar's
   conversations, or its unread threads in the order the sidebar shows them. */
export const activityStops = ({
  list,
  now,
  page,
  tab,
  thread,
}: {
  readonly list: Pick<ActivityList, "groups" | "openId" | "shown">;
  readonly now: Date;
  readonly page: ThreadsPage | null;
  readonly tab: ShownActivityTab;
  readonly thread: OpenThread | null;
}): ActivityStops => {
  if (isConversationTab(tab)) {
    return conversationStops(tab, list);
  }
  const stops =
    page === null
      ? []
      : threadDays(page, now).flatMap((day) =>
          day.items.map((row) => threadStop(row.thread, row.latest.id))
        );
  return {
    open:
      stops.find((stop) => stop.id === thread?.threadId) ??
      (thread === null ? null : threadStop(thread, thread.threadId)),
    stops,
    unread: stops,
  };
};
