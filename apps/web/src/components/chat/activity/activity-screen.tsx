import {
  NO_SIDEBAR_THREADS,
  type SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { BellIcon, CheckIcon, type Icon } from "@phosphor-icons/react";
import { isConversationTab } from "@/chat/activity/activity-groups";
import { activityStops } from "@/chat/activity/activity-stops";
import { listedThreads, type OpenThread } from "@/chat/activity/open-thread";
import { useActivityList } from "@/chat/activity/use-activity-list";
import type { ChatData } from "@/chat/data/chat-data";
import { conversationContent } from "@/chat/messages/conversation-content";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ACTIVITY_TAB_ICON } from "@/components/chat/activity/activity-tab-meta";
import { ActivityTabs } from "@/components/chat/activity/activity-tabs";
import { ActivityList } from "@/components/chat/activity/list/activity-list";
import { ActivityPane } from "@/components/chat/activity/list/activity-pane";
import { useActivityKeys } from "@/components/chat/activity/list/use-activity-keys";
import { useDockedThread } from "@/components/chat/activity/use-docked-thread";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ThreadsList } from "@/components/chat/threads/threads-list";
import { usePaneId } from "@/panes/pane-context";

const EMPTY: Record<
  ShownActivityTab,
  { readonly description: string; readonly glyph: Icon; readonly title: string }
> = {
  unread: {
    title: "You're all caught up",
    description: "New messages, mentions and replies land here.",
    glyph: CheckIcon,
  },
  mentions: {
    title: "No new mentions",
    description: "When someone mentions you, it lands here.",
    glyph: ACTIVITY_TAB_ICON.mentions,
  },
  dms: {
    title: "No new direct messages",
    description: "DMs with something new land here.",
    glyph: ACTIVITY_TAB_ICON.dms,
  },
  threads: {
    title: "No new replies",
    description: "Threads you follow land here after their next reply.",
    glyph: ACTIVITY_TAB_ICON.threads,
  },
  all: {
    title: "No conversations yet",
    description: "Your channels and DMs show up here once they sync.",
    glyph: ACTIVITY_TAB_ICON.all,
  },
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
  const actions = useActivityKeys({
    ...activityStops({
      list,
      now,
      page: listedThreads(data, thread),
      tab,
      thread,
    }),
    pinned: requested !== undefined,
  });
  const inPane = usePaneId() !== null;
  useDockedThread(inPane ? null : thread);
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
          description={EMPTY[tab].description}
          glyph={EMPTY[tab].glyph}
          title={EMPTY[tab].title}
        />
      </HomeBody>
    );
  }
  return (
    <ActivityPane
      content={conversationContent(data)}
      conversation={data.messages.data?.conversation ?? open.conversation}
      key={open.conversation.id}
      onMarkRead={actions.markRead}
      row={open}
    />
  );
}
