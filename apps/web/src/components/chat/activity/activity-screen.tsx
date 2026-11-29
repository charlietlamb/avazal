import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { BellIcon } from "@phosphor-icons/react";
import { ACTIVITY_EMPTY } from "@/chat/activity/activity-empty";
import { type ActivityOpen, openedThread } from "@/chat/activity/activity-open";
import { activityStops } from "@/chat/activity/activity-stops";
import { listedThreads } from "@/chat/activity/open-thread";
import { useActivityList } from "@/chat/activity/use-activity-list";
import type { ChatData } from "@/chat/data/chat-data";
import { conversationContent } from "@/chat/messages/conversation-content";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityFilterMenu } from "@/components/chat/activity/activity-filter-menu";
import { ActivityList } from "@/components/chat/activity/list/activity-list";
import { ActivityPane } from "@/components/chat/activity/list/activity-pane";
import { useActivityKeys } from "@/components/chat/activity/list/use-activity-keys";
import { useDockedThread } from "@/components/chat/activity/use-docked-thread";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { BellArt } from "@/components/shell/empty-art";
import { usePaneId } from "@/panes/pane-context";

/* The list lives in the sidebar (Paper "Notifications · sidebar nav · round 2",
   A); the panel shows the open conversation, with an open thread docked beside
   it. A split pane has no sidebar, so there it keeps its own list. */
export function ActivityScreen({
  data,
  requested,
  rows,
  tab,
}: {
  readonly data: ChatData;
  readonly requested: ActivityOpen | undefined;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
}) {
  const list = useActivityList({
    requested,
    rows,
    tab,
    threads: listedThreads(data, openedThread(requested ?? null)),
  });
  const actions = useActivityKeys({
    ...activityStops({ list, tab }),
    pinned: requested !== undefined,
  });
  const inPane = usePaneId() !== null;
  useDockedThread(inPane ? null : openedThread(list.open));
  const open =
    rows.find((row) => row.conversation.id === list.open?.conversationId) ??
    null;
  if (inPane) {
    return (
      <HomeScreen>
        <HomeHeader icon={BellIcon} title="Notifications">
          <ActivityFilterMenu active={tab} />
        </HomeHeader>
        <ActivityList className="pr-2 pb-4 pl-4" list={list} tab={tab} />
      </HomeScreen>
    );
  }
  if (open === null) {
    return data.sidebar.loading && rows.length === 0 ? null : (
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
