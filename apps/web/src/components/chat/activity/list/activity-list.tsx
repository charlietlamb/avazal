import { cn } from "@avazal/ui/lib/utils";
import type { ActivityList as List } from "@/chat/activity/use-activity-list";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityGroup } from "@/components/chat/activity/list/activity-group";

export function ActivityList({
  className,
  list,
  tab,
}: {
  readonly className: string;
  readonly list: List;
  readonly tab: ShownActivityTab;
}) {
  return (
    <nav
      aria-label="Notifications conversations"
      className={cn(
        "flex min-w-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]",
        className
      )}
    >
      {list.groups.map((group) => (
        <ActivityGroup
          folded={list.folded.has(group.kind)}
          group={group}
          key={group.kind}
          onToggle={() => list.toggle(group.kind)}
          openId={list.openId}
          tab={tab}
        />
      ))}
    </nav>
  );
}
