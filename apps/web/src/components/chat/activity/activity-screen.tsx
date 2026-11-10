import type {
  ActivityCounts,
  ActivityPage,
  SidebarRow,
} from "@avazal/schema/chat/api/read";
import { isActivityDone } from "@avazal/schema/chat/messages/saved";
import { List } from "@avazal/ui/components/list/list";
import { BellIcon } from "@phosphor-icons/react";
import {
  type ActivityRowModel,
  activityDays,
} from "@/chat/activity/activity-rows";
import { unreadCount } from "@/chat/activity/unread-groups";
import { useActivityDone } from "@/chat/activity/use-activity-done";
import type { LoadFailure } from "@/chat/data/chat-data";
import type { FeedTab } from "@/chat/view/chat-view";
import { ActivityRow } from "@/components/chat/activity/activity-row";
import { ActivityTabs } from "@/components/chat/activity/activity-tabs";
import { CheckIcon } from "@/components/chat/chat-icons";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const EMPTY_COPY: Record<FeedTab, string> = {
  all: "Mentions, replies, reactions and DMs show up here.",
  dms: "New direct messages show up here.",
  mentions: "When someone mentions you, it shows up here.",
  threads: "Replies in threads you follow show up here.",
};

export function ActivityScreen({
  counts,
  loading,
  failure,
  page,
  rows,
  tab,
}: {
  readonly counts: ActivityCounts | null;
  readonly loading: boolean;
  readonly failure?: LoadFailure | null;
  readonly page: ActivityPage;
  readonly rows: readonly SidebarRow[];
  readonly tab: FeedTab;
}) {
  const { now, workspaceId } = useChatDirectory();
  const { done, markDone } = useActivityDone(workspaceId);
  const shown = page.items.filter(
    (item) =>
      !isActivityDone(
        done,
        {
          conversationId: item.message.conversationId,
          messageId: item.message.id,
        },
        item.at
      )
  );
  const days = activityDays(shown, page.conversations, rows, now);
  const onDone = (row: ActivityRowModel, label: string) =>
    markDone(
      {
        conversationId: row.item.message.conversationId,
        messageId: row.item.message.id,
      },
      label
    );
  return (
    <HomeScreen>
      <HomeHeader
        icon={BellIcon}
        tabs={
          <ActivityTabs
            active={tab}
            counts={counts}
            unread={unreadCount(rows)}
          />
        }
        title="Activity"
      />
      <HomeBody
        empty={
          <ListEmpty
            description={EMPTY_COPY[tab]}
            icon={<CheckIcon />}
            title="You're all caught up"
          />
        }
        failure={failure}
        isEmpty={days.length === 0}
        loading={loading}
      >
        <List>
          {days.map((day) => (
            <List.Group key={day.key} label={<span>{day.label}</span>}>
              {day.items.map((row) => (
                <ActivityRow key={row.key} onDone={onDone} row={row} />
              ))}
            </List.Group>
          ))}
        </List>
      </HomeBody>
    </HomeScreen>
  );
}
