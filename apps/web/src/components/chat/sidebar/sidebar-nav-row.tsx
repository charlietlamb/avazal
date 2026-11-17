import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatLink } from "@/components/chat/chat-link";
import { SidebarNoteTooltip } from "@/components/chat/sidebar/sidebar-note-tooltip";

export function SidebarNavRow({
  active,
  count,
  icon,
  label,
  note,
  to,
  unread = false,
}: {
  readonly active: boolean;
  readonly count: number;
  readonly icon: ReactNode;
  readonly label: string;
  readonly note?: string;
  readonly to: ChatView;
  readonly unread?: boolean;
}) {
  return (
    <SidebarItem>
      <SidebarNoteTooltip note={note}>
        <SidebarItem.Button
          active={active}
          className="h-6.5"
          render={<ChatLink to={to} />}
        >
          <SidebarItem.Icon>{icon}</SidebarItem.Icon>
          <SidebarItem.Label className={cn(unread && "font-semibold text-ink")}>
            {label}
          </SidebarItem.Label>
          <SidebarItem.Slot variant="count">
            {count > 0 ? count : null}
          </SidebarItem.Slot>
        </SidebarItem.Button>
      </SidebarNoteTooltip>
    </SidebarItem>
  );
}
