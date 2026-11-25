import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { Leaving } from "@avazal/ui/components/leaving";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import { useLeaving } from "@avazal/ui/hooks/use-leaving";
import {
  ACTIVITY_GROUP_LABEL,
  type ActivityGroup as Group,
} from "@/chat/activity/activity-groups";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ActivityListRow } from "@/components/chat/activity/list/activity-list-row";

const rowKey = (row: SidebarRow) => row.conversation.id;

export function ActivityGroup({
  folded,
  group,
  onToggle,
  openId,
  tab,
  threaded,
}: {
  readonly folded: boolean;
  readonly group: Group;
  readonly onToggle: () => void;
  readonly openId: ConversationId | null;
  readonly tab: ShownActivityTab;
  readonly threaded: ReadonlySet<ConversationId>;
}) {
  const rows = useLeaving(group.rows, rowKey);
  return (
    <SidebarSection
      className={
        group.kind === "muted"
          ? "mt-3 border-border-subtle border-t"
          : undefined
      }
      count={group.rows.length}
      data-group={group.kind}
      folded={folded}
      label={ACTIVITY_GROUP_LABEL[group.kind]}
      onToggle={onToggle}
    >
      {rows.items.map((row) => (
        <SidebarItem key={row.conversation.id}>
          <Leaving
            leaving={rows.leaving(row.conversation.id)}
            onLeft={() => rows.left(row.conversation.id)}
          >
            <ActivityListRow
              active={row.conversation.id === openId}
              replies={threaded.has(row.conversation.id)}
              row={row}
              tab={tab}
            />
          </Leaving>
        </SidebarItem>
      ))}
    </SidebarSection>
  );
}
