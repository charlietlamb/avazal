import { useLeaving } from "@avazal/ui/hooks/use-leaving";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import type { ActivityGroup as Group } from "@/chat/activity/activity-groups";
import { openKey } from "@/chat/activity/activity-open";
import type { ActivityList as List } from "@/chat/activity/use-activity-list";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityGroup } from "@/components/chat/activity/list/activity-group";
import { useRevealActive } from "@/components/chat/activity/list/use-reveal-active";

const groupKey = (group: Group) => group.kind;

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
  const groups = useLeaving(list.groups, groupKey);
  useRevealActive(ref, list.open === null ? null : openKey(list.open));
  return (
    <nav
      aria-label="Notifications"
      className={cn(
        "flex min-w-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable] [&_[data-active]]:scroll-my-10",
        className
      )}
      ref={ref}
    >
      {groups.items.map((group) => (
        <ActivityGroup
          folded={list.folded.has(group.kind)}
          group={group}
          key={group.kind}
          leaving={groups.leaving(group.kind)}
          onLeft={groups.left}
          onToggle={() => list.toggle(group.kind)}
          open={list.open}
          tab={tab}
        />
      ))}
    </nav>
  );
}
