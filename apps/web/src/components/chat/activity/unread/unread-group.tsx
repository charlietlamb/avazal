import type { ConversationId } from "@avazal/schema/chat/ids";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
import {
  type UnreadGroup as Group,
  UNREAD_GROUP_LABEL,
} from "@/chat/activity/unread-groups";
import { UnreadRow } from "@/components/chat/activity/unread/unread-row";

export function UnreadGroup({
  folded,
  group,
  onToggle,
  openId,
}: {
  readonly folded: boolean;
  readonly group: Group;
  readonly onToggle: () => void;
  readonly openId: ConversationId | null;
}) {
  const Caret = folded ? CaretRightIcon : CaretDownIcon;
  return (
    <div className="flex flex-col not-first:pt-3">
      <h3 className="font-medium text-ink-faint text-xs">
        <button
          aria-expanded={!folded}
          className="flex h-7 w-full items-center gap-1.5 rounded-sm pr-1 pl-2 outline-none hover:text-ink-muted focus-visible:text-ink-muted"
          onClick={onToggle}
          type="button"
        >
          <Caret aria-hidden="true" className="size-2.5" weight="bold" />
          <span className="flex-1 text-left">
            {UNREAD_GROUP_LABEL[group.kind]}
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
          {group.rows.map((row) => (
            <UnreadRow
              active={row.conversation.id === openId}
              key={row.conversation.id}
              row={row}
            />
          ))}
        </SidebarMenu>
      )}
    </div>
  );
}
