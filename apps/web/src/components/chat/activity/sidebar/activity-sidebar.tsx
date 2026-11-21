import type {
  SidebarRow,
  SidebarThreads,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { ChecksIcon } from "@phosphor-icons/react";
import { activityStops } from "@/chat/activity/activity-stops";
import type { OpenThread } from "@/chat/activity/open-thread";
import { useActivityList } from "@/chat/activity/use-activity-list";
import { useReadStops } from "@/chat/activity/use-read-stops";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityList } from "@/components/chat/activity/list/activity-list";
import { MarkReadButton } from "@/components/chat/activity/mark-read-button";
import { ActivitySidebarTabs } from "@/components/chat/activity/sidebar/activity-sidebar-tabs";
import { ActivityThreads } from "@/components/chat/activity/sidebar/activity-threads";
import { NewMessageButton } from "@/components/chat/new-message/new-message-button";
import { NewMessageCommand } from "@/components/chat/new-message/new-message-command";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

const EMPTY: Record<ShownActivityTab, string> = {
  unread: "Nothing unread",
  mentions: "No mentions",
  dms: "No unread DMs",
  threads: "No unread threads",
  all: "No conversations yet",
};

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
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
  readonly threads: SidebarThreads;
}) {
  const list = useActivityList({ requested, rows, tab, threads });
  const read = useReadStops();
  const { now } = useChatDirectory();
  const empty =
    tab === "threads"
      ? followed.page?.threads.length === 0
      : list.groups.length === 0;
  return (
    <>
      <div className="titlebar flex h-11 shrink-0 items-center gap-0.5 px-2">
        <h2 className="flex-1 truncate px-2 font-semibold text-ink text-label leading-5">
          Notifications
        </h2>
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
      </div>
      <ActivitySidebarTabs active={tab} countOf={list.countOf} />
      {empty ? (
        <p className="px-4 py-2.5 text-ink-faint text-xs leading-5">
          {EMPTY[tab]}
        </p>
      ) : null}
      {!empty && tab === "threads" && followed.page !== null ? (
        <ActivityThreads
          more={followed.more}
          open={followed.open}
          page={followed.page}
        />
      ) : null}
      {empty || tab === "threads" ? null : (
        <ActivityList className="px-2 pt-2.5 pb-4" list={list} tab={tab} />
      )}
    </>
  );
}
