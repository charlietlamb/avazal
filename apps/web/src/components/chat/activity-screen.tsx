import type { ActivityPage, SidebarRow } from "@avazal/schema/chat-api";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { activityDays } from "@/chat/activity-rows";
import type { ShownActivityTab } from "@/chat/chat-view";
import { ActivityRow } from "@/components/chat/activity-row";
import { ActivityTabs } from "@/components/chat/activity-tabs";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PaneMessage } from "@/components/layout/pane-message";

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
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ActivityTabs active={tab} counts={counts} />
      {days.length === 0 && !loading ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <PaneMessage
            description={EMPTY_COPY[tab]}
            title="You're all caught up"
          />
        </div>
      ) : (
        <SkeletonScope loading={loading}>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 pb-4 [scrollbar-gutter:stable]">
            {days.map((day) => (
              <section className="flex flex-col" key={day.key}>
                <h3 className="flex h-7.5 shrink-0 items-end px-4.5 pb-1.5 font-medium text-ink-subtle text-xs">
                  {day.label}
                </h3>
                <div className="flex flex-col gap-0.5">
                  {day.rows.map((row) => (
                    <ActivityRow key={row.key} row={row} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </SkeletonScope>
      )}
    </section>
  );
}
