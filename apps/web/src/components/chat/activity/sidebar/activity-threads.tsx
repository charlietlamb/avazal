import type { FollowedThread, ThreadsPage } from "@avazal/schema/chat/api/read";
import { Leaving } from "@avazal/ui/components/leaving";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { useLeaving } from "@avazal/ui/hooks/use-leaving";
import { cn } from "@avazal/ui/lib/utils";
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
      className="flex min-w-0 flex-1 flex-col overflow-y-auto px-2 pt-2.5 pb-4 [scrollbar-gutter:stable] [&_[data-active]]:scroll-my-10"
      ref={ref}
    >
      {threadDays({ ...page, threads: threads.items }, now).map(
        (day, index) => (
          <Leaving
            key={day.key}
            leaving={day.items.every(leaving)}
            onLeft={left(day.items)}
          >
            <div className={cn("flex flex-col", index > 0 && "pt-3")}>
              <h3 className="flex h-7 items-center px-2 font-medium text-ink-faint text-xs">
                {day.label}
              </h3>
              <SidebarMenu className="gap-px">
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
              </SidebarMenu>
            </div>
          </Leaving>
        )
      )}
      <ListEnd onReach={more} />
    </nav>
  );
}
