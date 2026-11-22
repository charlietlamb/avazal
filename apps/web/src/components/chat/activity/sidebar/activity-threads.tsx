import type { FollowedThread, ThreadsPage } from "@avazal/schema/chat/api/read";
import { Leaving } from "@avazal/ui/components/leaving";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import { useLeaving } from "@avazal/ui/hooks/use-leaving";
import { useRef } from "react";
import type { OpenThread } from "@/chat/activity/open-thread";
import { type ThreadRowModel, threadDays } from "@/chat/messages/thread-rows";
import { useRevealActive } from "@/components/chat/activity/list/use-reveal-active";
import { ActivityThreadRow } from "@/components/chat/activity/sidebar/activity-thread-row";
import { ListEnd } from "@/components/chat/home/list-end";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const threadKey = (thread: FollowedThread) => thread.root.id;

export function ActivityThreads({
  more,
  open,
  page,
}: {
  readonly more: (() => void) | null;
  readonly open: OpenThread | null;
  readonly page: ThreadsPage;
}) {
  const { now } = useChatDirectory();
  const ref = useRef<HTMLElement>(null);
  useRevealActive(ref, open?.threadId ?? null);
  const threads = useLeaving(page.threads, threadKey);
  const leaving = (row: ThreadRowModel) => threads.leaving(row.thread.threadId);
  const left = (rows: readonly ThreadRowModel[]) => () => {
    for (const row of rows) {
      threads.left(row.thread.threadId);
    }
  };
  return (
    <nav
      aria-label="Followed threads"
      className="flex min-w-0 flex-1 flex-col overflow-y-auto px-2 pb-4 [scrollbar-gutter:stable] [&_[data-active]]:scroll-my-10"
      ref={ref}
    >
      {threadDays({ ...page, threads: threads.items }, now).map((day) => (
        <Leaving
          key={day.key}
          leaving={day.items.every(leaving)}
          onLeft={left(day.items)}
        >
          <SidebarSection count={day.items.length} label={day.label}>
            {day.items.map((row) => (
              <SidebarItem key={row.key}>
                <Leaving leaving={leaving(row)} onLeft={left([row])}>
                  <ActivityThreadRow
                    active={row.thread.threadId === open?.threadId}
                    row={row}
                  />
                </Leaving>
              </SidebarItem>
            ))}
          </SidebarSection>
        </Leaving>
      ))}
      <ListEnd onReach={more} />
    </nav>
  );
}
