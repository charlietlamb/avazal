import { Leaving } from "@avazal/ui/components/leaving";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import { useLeaving } from "@avazal/ui/hooks/use-leaving";
import {
  ACTIVITY_GROUP_LABEL,
  type ActivityGroup as Group,
  groupItems,
  itemKey,
} from "@/chat/activity/activity-groups";
import type { ActivityOpen } from "@/chat/activity/activity-open";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityListRow } from "@/components/chat/activity/list/activity-list-row";
import { ActivityThreadRow } from "@/components/chat/activity/list/activity-thread-row";

export function ActivityGroup({
  folded,
  group,
  onToggle,
  open,
  tab,
}: {
  readonly folded: boolean;
  readonly group: Group;
  readonly onToggle: () => void;
  readonly open: ActivityOpen | null;
  readonly tab: ShownActivityTab;
}) {
  const listed = groupItems(group);
  const items = useLeaving(listed, itemKey);
  const recent = group.kind === "recent";
  return (
    <SidebarSection
      className={
        group.kind === "muted"
          ? "mt-3 border-border-subtle border-t"
          : undefined
      }
      count={recent ? undefined : listed.length}
      data-group={group.kind}
      folded={folded}
      label={ACTIVITY_GROUP_LABEL[group.kind]}
      onToggle={recent ? undefined : onToggle}
    >
      {items.items.map((item) => {
        const key = itemKey(item);
        return (
          <SidebarItem key={key}>
            <Leaving
              leaving={items.leaving(key)}
              onLeft={() => items.left(key)}
            >
              {item.kind === "thread" ? (
                <ActivityThreadRow
                  active={open?.threadId === key}
                  row={item.row}
                  tab={tab}
                />
              ) : (
                <ActivityListRow
                  active={
                    open?.threadId === undefined && open?.conversationId === key
                  }
                  recent={recent}
                  row={item.row}
                  tab={tab}
                />
              )}
            </Leaving>
          </SidebarItem>
        );
      })}
    </SidebarSection>
  );
}
