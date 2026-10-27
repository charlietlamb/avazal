import type { ActivityPage, SidebarRow } from "@avazal/schema/chat-api";
import { ListGroup } from "@avazal/ui/components/list-group";
import { activityDays } from "@/chat/activity-rows";
import type { ShownActivityTab } from "@/chat/chat-view";
import { ActivityRow } from "@/components/chat/activity-row";
import { ActivityTabs } from "@/components/chat/activity-tabs";
import { useChatDirectory } from "@/components/chat/chat-context";
import { HomeBody } from "@/components/chat/home/home-body";
import { HomeScreen } from "@/components/chat/home/home-screen";
import { ListEmpty } from "@/components/chat/home/list-empty";

const EMPTY_COPY: Record<ShownActivityTab, string> = {
  all: "Mentions, replies, reactions and DMs show up here.",
  dms: "New direct messages show up here.",
  mentions: "When someone mentions you, it shows up here.",
  threads: "Replies in threads you follow show up here.",
};

export function ActivityScreen({
  counts,
  loading,
  page,
  rows,
  tab,
}: {
  readonly counts: Readonly<Record<ShownActivityTab, number | null>>;
  readonly loading: boolean;
  readonly page: ActivityPage;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
}) {
  const { now } = useChatDirectory();
  const days = activityDays(page.items, page.conversations, rows, now);
  return (
    <HomeScreen>
      <ActivityTabs active={tab} counts={counts} />
      <HomeBody
        empty={
          <ListEmpty
            description={EMPTY_COPY[tab]}
            title="You're all caught up"
          />
        }
        isEmpty={days.length === 0}
        loading={loading}
      >
        {days.map((day) => (
          <ListGroup key={day.key} label={day.label}>
            {day.items.map((row) => (
              <ActivityRow key={row.key} row={row} />
            ))}
          </ListGroup>
        ))}
      </HomeBody>
    </HomeScreen>
  );
}
