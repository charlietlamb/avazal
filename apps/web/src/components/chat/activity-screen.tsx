import type { ActivityPage, SidebarRow } from "@avazal/schema/chat-api";
import { isActivityDone } from "@avazal/schema/chat-saved";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { List } from "@avazal/ui/components/list";
import { BellIcon } from "@phosphor-icons/react";
import { type ActivityRowModel, activityDays } from "@/chat/activity-rows";
import type { LoadFailure } from "@/chat/chat-data";
import type { ShownActivityTab } from "@/chat/chat-view";
import { useActivityDone } from "@/chat/use-activity-done";
import { ActivityRow } from "@/components/chat/activity-row";
import { ActivityTabs } from "@/components/chat/activity-tabs";
import { useChatDirectory } from "@/components/chat/chat-context";
import { CheckIcon } from "@/components/chat/chat-icons";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeHeader } from "@/components/chat/home/home-header";
import { HomeScreen } from "@/components/chat/home/home-screen";

const EMPTY_COPY: Record<ShownActivityTab, string> = {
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
  readonly counts: Readonly<Record<ShownActivityTab, number | null>>;
  readonly loading: boolean;
  readonly failure?: LoadFailure | null;
  readonly page: ActivityPage;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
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
        tabs={<ActivityTabs active={tab} counts={counts} />}
        title="Activity"
      />
      <HomeBody
        empty={
          <EmptyState variant="list">
            <EmptyState.Icon>
              <CheckIcon />
            </EmptyState.Icon>
            <EmptyState.Content>
              <EmptyState.Title>You're all caught up</EmptyState.Title>
              <EmptyState.Description>{EMPTY_COPY[tab]}</EmptyState.Description>
            </EmptyState.Content>
          </EmptyState>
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
