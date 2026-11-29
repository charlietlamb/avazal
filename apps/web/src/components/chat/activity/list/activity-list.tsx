import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import { openKey } from "@/chat/activity/activity-open";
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
  useRevealActive(ref, openKey(list.open));
  return (
    <nav
      aria-label="Notifications"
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
          open={list.open}
          tab={tab}
        />
      ))}
    </nav>
  );
}
