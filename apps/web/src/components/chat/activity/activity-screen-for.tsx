import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { ChatData } from "@/chat/data/chat-data";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { placeholderActivity } from "@/chat/view/placeholders";
import { ActivityScreen } from "@/components/chat/activity/activity-screen";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ActivityScreenFor({
  data,
  rows,
  tab,
}: {
  readonly data: ChatData;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
}) {
  const { now } = useChatDirectory();
  return (
    <ActivityScreen
      counts={data.activityCounts}
      failure={data.activity.failure}
      loading={data.activity.data === null}
      page={data.activity.data ?? placeholderActivity(now)}
      rows={rows}
      tab={tab}
    />
  );
}
