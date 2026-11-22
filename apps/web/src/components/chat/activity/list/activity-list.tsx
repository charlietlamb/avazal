import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import type { ActivityList as List } from "@/chat/activity/use-activity-list";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityGroup } from "@/components/chat/activity/list/activity-group";
import { useRevealActive } from "@/components/chat/activity/list/use-reveal-active";

export function ActivityList({
  className,
  list,
  tab,
}: {
  readonly className: string;
  readonly list: List;
  readonly tab: ShownActivityTab;
}) {
  const ref = useRef<HTMLElement>(null);
  useRevealActive(ref, list.openId);
  return (
    <nav
      aria-label="Notifications conversations"
      className={cn(
        "flex min-w-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable] [&_[data-active]]:scroll-my-10",
        className
      )}
      ref={ref}
    >
      {list.groups.map((group) => (
        <ActivityGroup
          folded={list.folded.has(group.kind)}
          group={group}
          key={group.kind}
          onToggle={() => list.toggle(group.kind)}
          openId={list.openId}
          tab={tab}
          threaded={list.threaded}
        />
      ))}
    </nav>
  );
}
