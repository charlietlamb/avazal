import {
  NO_SIDEBAR_THREADS,
  type SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { BellIcon } from "@phosphor-icons/react";
import { ACTIVITY_EMPTY } from "@/chat/activity/activity-empty";
import { isConversationTab } from "@/chat/activity/activity-groups";
import { activityStops } from "@/chat/activity/activity-stops";
import { listedThreads, type OpenThread } from "@/chat/activity/open-thread";
import { useActivityList } from "@/chat/activity/use-activity-list";
import type { ChatData } from "@/chat/data/chat-data";
import { conversationContent } from "@/chat/messages/conversation-content";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityTabs } from "@/components/chat/activity/activity-tabs";
import { ActivityList } from "@/components/chat/activity/list/activity-list";
import { ActivityPane } from "@/components/chat/activity/list/activity-pane";
import { useActivityKeys } from "@/components/chat/activity/list/use-activity-keys";
import { useDockedThread } from "@/components/chat/activity/use-docked-thread";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ThreadsList } from "@/components/chat/threads/threads-list";
import { InlineError } from "@/components/errors/inline-error";
import { BellArt } from "@/components/shell/empty-art";
import { usePaneId } from "@/panes/pane-context";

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
          tabs={
            <HomeTabBar label="Notifications">
              <ActivityTabs active={tab} countOf={list.countOf} />
            </HomeTabBar>
          }
          title="Notifications"
        />
        {isConversationTab(tab) ? (
          <ActivityList className="pr-2 pb-4 pl-4" list={list} tab={tab} />
        ) : (
          <ThreadsList data={data} />
        )}
      </HomeScreen>
    );
  }
  if (!isConversationTab(tab) && data.threads.failure) {
    return (
      <InlineError
        className="m-4"
        error={data.threads.failure.error}
        onRetry={data.threads.failure.retry}
        subject="this view"
      />
    );
  }
  if (open === null) {
    return loading ? null : (
      <EmptyState data-activity-pane-empty="" variant="art">
        <EmptyState.Icon>
          <BellArt />
        </EmptyState.Icon>
        <EmptyState.Title>You're all caught up</EmptyState.Title>
        <EmptyState.Description>
          {ACTIVITY_EMPTY[tab].description}
        </EmptyState.Description>
      </EmptyState>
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
