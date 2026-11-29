import { Leaving } from "@avazal/ui/components/leaving";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import { useLeaving } from "@avazal/ui/hooks/use-leaving";
import { memo } from "react";
import {
  ACTIVITY_GROUP_LABEL,
  type ActivityItem,
  type ActivityGroup as Group,
  groupItems,
  itemKey,
} from "@/chat/activity/activity-groups";
import type { ActivityOpen } from "@/chat/activity/activity-open";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityListRow } from "@/components/chat/activity/list/activity-list-row";
import { ActivityThreadRow } from "@/components/chat/activity/list/activity-thread-row";

interface ItemProps {
  readonly active: boolean;
  readonly item: ActivityItem;
  readonly leaving: boolean;
  readonly onLeft: (key: string) => void;
  readonly tab: ShownActivityTab;
}

const isActive = (item: ActivityItem, open: ActivityOpen | null) =>
  item.kind === "thread"
    ? open?.threadId === itemKey(item)
    : open?.threadId === undefined && open?.conversationId === itemKey(item);

const ActivityGroupItem = memo(
  function ActivityGroupItem({
    active,
    item,
    leaving,
    onLeft,
    tab,
  }: ItemProps) {
    return (
      <SidebarItem>
        <Leaving leaving={leaving} onLeft={() => onLeft(itemKey(item))}>
          {item.kind === "thread" ? (
            <ActivityThreadRow active={active} row={item.row} tab={tab} />
          ) : (
            <ActivityListRow active={active} row={item.row} tab={tab} />
          )}
        </Leaving>
      </SidebarItem>
    );
  },
  (before, after) =>
    before.item.row === after.item.row &&
    before.active === after.active &&
    before.leaving === after.leaving &&
    before.onLeft === after.onLeft &&
    before.tab === after.tab
);

const NONE: readonly ActivityItem[] = [];

export function ActivityGroup({
  folded,
  group,
  leaving,
  onLeft,
  onToggle,
  open,
  tab,
}: {
  readonly folded: boolean;
  readonly group: Group;
  readonly leaving: boolean;
  readonly onLeft: (kind: Group["kind"]) => void;
  readonly onToggle: () => void;
  readonly open: ActivityOpen | null;
  readonly tab: ShownActivityTab;
}) {
  const listed = leaving ? NONE : groupItems(group);
  const items = useLeaving(listed, itemKey);
  return (
    <Leaving leaving={leaving} onLeft={() => onLeft(group.kind)}>
      <SidebarSection
        className={
          group.kind === "muted"
            ? "mt-3 border-border-subtle border-t"
            : undefined
        }
        count={listed.length}
        data-group={group.kind}
        folded={folded}
        label={ACTIVITY_GROUP_LABEL[group.kind]}
        onToggle={onToggle}
      >
        {items.items.map((item) => {
          const key = itemKey(item);
          return (
            <ActivityGroupItem
              active={isActive(item, open)}
              item={item}
              key={key}
              leaving={items.leaving(key)}
              onLeft={items.left}
              tab={tab}
            />
          );
        })}
      </SidebarSection>
    </Leaving>
  );
}
