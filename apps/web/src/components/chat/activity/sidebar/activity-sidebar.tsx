import type { SidebarRow, ThreadsPage } from "@avazal/schema/chat/api/read";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import { ChecksIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { ACTIVITY_EMPTY } from "@/chat/activity/activity-empty";
import type { ActivityOpen } from "@/chat/activity/activity-open";
import { PLACEHOLDER_ACTIVITY_LIST } from "@/chat/activity/activity-placeholders";
import { activityStops } from "@/chat/activity/activity-stops";
import { useActivityList } from "@/chat/activity/use-activity-list";
import { useReadStops } from "@/chat/activity/use-read-stops";
import { sidebarQuery } from "@/chat/data/chat-queries";
import { useSettledFailure } from "@/chat/data/query-failure";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityFilterMenu } from "@/components/chat/activity/activity-filter-menu";
import { ActivityList } from "@/components/chat/activity/list/activity-list";
import { MarkReadButton } from "@/components/chat/activity/mark-read-button";
import { NewMessageCommand } from "@/components/chat/new-message/new-message-command";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { InlineError } from "@/components/errors/inline-error";
import { SidebarHead } from "@/components/shell/sidebar-head";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

const LIST = "px-2 pb-4";

export function ActivitySidebar({
  requested,
  rows,
  tab,
  threads,
}: {
  readonly requested: ActivityOpen | undefined;
  readonly rows: readonly SidebarRow[] | null;
  readonly tab: ShownActivityTab;
  readonly threads: ThreadsPage | null;
}) {
  const list = useActivityList({ requested, rows: rows ?? [], tab, threads });
  const read = useReadStops();
  const { workspaceId } = useChatDirectory();
  const sidebar = useQuery({ ...sidebarQuery(workspaceId), enabled: false });
  const failure = useSettledFailure(sidebar, `${workspaceId}`);
  const loading = rows === null;
  const body = () => {
    if (loading && failure !== null) {
      return (
        <InlineError
          className="mx-2"
          error={failure.error}
          onRetry={failure.retry}
          subject="notifications"
        />
      );
    }
    if (loading) {
      return (
        <SidebarSection.Skeleton
          data-activity-skeleton=""
          label="Loading notifications"
        >
          <ActivityList
            className={LIST}
            list={PLACEHOLDER_ACTIVITY_LIST}
            tab={tab}
          />
        </SidebarSection.Skeleton>
      );
    }
    const quiet = list.groups.every(
      (group) => group.kind === "muted" || group.kind === "recent"
    );
    const caughtUp = list.groups.some((group) => group.kind === "recent");
    return (
      <>
        {quiet && !caughtUp ? (
          <EmptyState className="mx-2" data-activity-empty="" variant="sidebar">
            <EmptyState.Title>{ACTIVITY_EMPTY[tab].title}</EmptyState.Title>
          </EmptyState>
        ) : null}
        <ActivityList className={LIST} list={list} tab={tab} />
      </>
    );
  };
  return (
    <>
      <SidebarHead title="Notifications">
        <MarkReadButton
          icon={ChecksIcon}
          label="Mark all read"
          onClick={() => read(activityStops({ list, tab }).unread)}
          shortcut="⇧E"
        />
        <ActivityFilterMenu active={tab} />
        <NewMessageCommand />
        <SidebarToggle />
      </SidebarHead>
      {body()}
    </>
  );
}
