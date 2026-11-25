import type {
  SidebarRow,
  SidebarThreads,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import { ChecksIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { ACTIVITY_EMPTY } from "@/chat/activity/activity-empty";
import { PLACEHOLDER_ACTIVITY_LIST } from "@/chat/activity/activity-placeholders";
import { activityStops } from "@/chat/activity/activity-stops";
import type { OpenThread } from "@/chat/activity/open-thread";
import { useActivityList } from "@/chat/activity/use-activity-list";
import { useReadStops } from "@/chat/activity/use-read-stops";
import { sidebarQuery, threadsQuery } from "@/chat/data/chat-queries";
import { useSettledFailure } from "@/chat/data/query-failure";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityTabs } from "@/components/chat/activity/activity-tabs";
import { ActivityList } from "@/components/chat/activity/list/activity-list";
import { MarkReadButton } from "@/components/chat/activity/mark-read-button";
import { ActivityThreads } from "@/components/chat/activity/sidebar/activity-threads";
import { HomeTabs } from "@/components/chat/home/home-tabs";
import { NewMessageButton } from "@/components/chat/new-message/new-message-button";
import { NewMessageCommand } from "@/components/chat/new-message/new-message-command";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { InlineError } from "@/components/errors/inline-error";
import { SidebarHead } from "@/components/shell/sidebar-head";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

const LIST = "px-2 pb-4";

export interface FollowedThreads {
  readonly more: (() => void) | null;
  readonly open: OpenThread | null;
  readonly page: ThreadsPage | null;
}

export function ActivitySidebar({
  followed,
  requested,
  rows,
  tab,
  threads,
}: {
  readonly followed: FollowedThreads;
  readonly requested: ConversationId | undefined;
  readonly rows: readonly SidebarRow[] | null;
  readonly tab: ShownActivityTab;
  readonly threads: SidebarThreads;
}) {
  const list = useActivityList({ requested, rows: rows ?? [], tab, threads });
  const read = useReadStops();
  const { now, workspaceId } = useChatDirectory();
  const query = useQuery({ ...threadsQuery(workspaceId), enabled: false });
  const threadsFailure = useSettledFailure(query, `${workspaceId}`);
  const sidebar = useQuery({ ...sidebarQuery(workspaceId), enabled: false });
  const sidebarFailure = useSettledFailure(sidebar, `${workspaceId}`);
  const thread = tab === "threads";
  const loading = thread ? followed.page === null : rows === null;
  const quiet = list.groups.every((group) => group.kind === "muted");
  const empty =
    !loading && (thread ? followed.page?.threads.length === 0 : quiet);
  const failure = thread ? threadsFailure : sidebarFailure;
  const body = () => {
    if (loading && failure !== null) {
      return (
        <InlineError
          className="mx-2"
          error={failure.error}
          onRetry={failure.retry}
          subject={thread ? "threads" : "notifications"}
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
    if (empty) {
      return (
        <>
          <EmptyState className="mx-2" data-activity-empty="" variant="sidebar">
            <EmptyState.Title>{ACTIVITY_EMPTY[tab].title}</EmptyState.Title>
          </EmptyState>
          {list.groups.length > 0 && (
            <ActivityList className={LIST} list={list} tab={tab} />
          )}
        </>
      );
    }
    if (thread && followed.page !== null) {
      return (
        <ActivityThreads
          more={followed.more}
          open={followed.open}
          page={followed.page}
        />
      );
    }
    return <ActivityList className={LIST} list={list} tab={tab} />;
  };
  return (
    <>
      <SidebarHead title="Notifications">
        <MarkReadButton
          icon={ChecksIcon}
          label="Mark all read"
          onClick={() =>
            read(
              activityStops({
                list,
                now,
                page: followed.page,
                tab,
                thread: followed.open,
              }).unread
            )
          }
          shortcut="⇧E"
        />
        <NewMessageButton />
        <NewMessageCommand />
        <SidebarToggle />
      </SidebarHead>
      <HomeTabs
        className="no-scrollbar scroll-fade-x mx-2 my-1 max-w-80 flex-none shrink-0 justify-between gap-2.5 overflow-x-auto pl-2 shadow-rule [&>a]:shrink-0"
        label="Notifications"
        size="sm"
      >
        <ActivityTabs active={tab} countOf={list.countOf} />
      </HomeTabs>
      {body()}
    </>
  );
}
