import {
  NO_SIDEBAR_THREADS,
  type SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { BellIcon } from "@phosphor-icons/react";
import { isConversationTab, unreadIds } from "@/chat/activity/activity-groups";
import {
  conversationStop,
  threadStop,
  threadStops,
} from "@/chat/activity/activity-stops";
import { type OpenThread, unreadThreads } from "@/chat/activity/open-thread";
import { useActivityList } from "@/chat/activity/use-activity-list";
import type { ChatData } from "@/chat/data/chat-data";
import {
  conversationContent,
  threadContent,
} from "@/chat/messages/conversation-content";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityTabs } from "@/components/chat/activity/activity-tabs";
import { ActivityList } from "@/components/chat/activity/list/activity-list";
import { ActivityPane } from "@/components/chat/activity/list/activity-pane";
import { useActivityKeys } from "@/components/chat/activity/list/use-activity-keys";
import { CheckIcon } from "@/components/chat/chat-icons";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ThreadsList } from "@/components/chat/threads/threads-list";
import { usePaneId } from "@/panes/pane-context";

const EMPTY_COPY: Record<ShownActivityTab, string> = {
  unread: "Unread channels, DMs, apps and thread replies show up here.",
  mentions: "Conversations where someone mentions you show up here.",
  dms: "Direct messages with something new show up here.",
  threads: "Followed threads show up here after their next reply.",
  all: "Your conversations show up here.",
};

/* The tabs and list live in the sidebar (Paper "Shell · Notifications in the
   rail · list in the sidebar"); the panel shows the open conversation. A split
   pane has no sidebar, so there it keeps its own tabs and list (Paper MP8). */
export function ActivityScreen({
  data,
  requested,
  rows,
  tab,
  thread,
}: {
  readonly data: ChatData;
  readonly requested: ConversationId | undefined;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
  readonly thread: OpenThread | null;
}) {
  const list = useActivityList({
    requested,
    rows,
    tab,
    threads: data.sidebar.data?.threads ?? NO_SIDEBAR_THREADS,
  });
  const { now } = useChatDirectory();
  const listed = isConversationTab(tab);
  const followed =
    data.threads.data === null
      ? null
      : unreadThreads(data.threads.data, thread);
  const followedStops = followed === null ? [] : threadStops(followed, now);
  const stops = listed
    ? list.shown.map((row) => conversationStop(tab, row.conversation.id))
    : followedStops;
  const listedOpen =
    list.openId === null ? null : conversationStop(tab, list.openId);
  const actions = useActivityKeys({
    open: listed ? listedOpen : thread && threadStop(thread),
    pinned: requested !== undefined,
    stops,
    unread: listed
      ? unreadIds(list.shown)
      : stops.map((stop) => stop.conversationId),
  });
  const inPane = usePaneId() !== null;
  const openId = isConversationTab(tab)
    ? list.openId
    : (thread?.conversationId ?? null);
  const open = rows.find((row) => row.conversation.id === openId) ?? null;
  const loading = isConversationTab(tab)
    ? data.sidebar.loading && rows.length === 0
    : data.threads.loading;
  if (inPane) {
    return (
      <HomeScreen>
        <HomeHeader
          icon={BellIcon}
          tabs={<ActivityTabs active={tab} countOf={list.countOf} />}
          title="Notifications"
        />
        {isConversationTab(tab) ? (
          <ActivityList
            className="pt-2.5 pr-2 pb-4 pl-4"
            list={list}
            tab={tab}
          />
        ) : (
          <ThreadsList data={data} />
        )}
      </HomeScreen>
    );
  }
  if (open === null) {
    return loading ? null : (
      <HomeBody>
        <ListEmpty
          description={EMPTY_COPY[tab]}
          icon={<CheckIcon />}
          title="You're all caught up"
        />
      </HomeBody>
    );
  }
  return (
    <ActivityPane
      content={conversationContent(data)}
      conversation={data.messages.data?.conversation ?? open.conversation}
      key={`${open.conversation.id}:${thread?.threadId ?? ""}`}
      onMarkRead={actions.markRead}
      row={open}
      thread={
        thread === null
          ? null
          : threadContent(data, open.conversation, thread.threadId, now)
      }
    />
  );
}
