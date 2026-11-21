import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { Leaving } from "@avazal/ui/components/leaving";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { useLeaving } from "@avazal/ui/hooks/use-leaving";
import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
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
  const Caret = folded ? CaretRightIcon : CaretDownIcon;
  const rows = useLeaving(group.rows, rowKey);
  return (
    <div className="flex flex-col not-first:pt-3">
      <h3 className="font-medium text-ink-faint text-xs">
        <button
          aria-expanded={!folded}
          className="flex h-7 w-full items-center gap-2 rounded-sm pr-1 pl-2 outline-none hover:text-ink-muted focus-visible:text-ink-muted"
          onClick={onToggle}
          type="button"
        >
          <span className="flex w-3.5 shrink-0 justify-center">
            <Caret aria-hidden="true" className="size-2.5" weight="bold" />
          </span>
          <span className="flex-1 text-left">
            {ACTIVITY_GROUP_LABEL[group.kind]}
          </span>
          {folded ? (
            <span className="min-w-4.5 text-center text-2xs text-ink-subtle">
              {group.rows.length}
            </span>
          ) : null}
        </button>
      </h3>
      {folded ? null : (
        <SidebarMenu className="gap-px">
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
        </SidebarMenu>
      )}
    </div>
  );
}
