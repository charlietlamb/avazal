import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatLink } from "@/components/chat/chat-link";

export function SidebarNavRow({
  active,
  count,
  icon,
  label,
  note,
  to,
}: {
  readonly active: boolean;
  readonly count: number;
  readonly icon: ReactNode;
  readonly label: string;
  readonly note?: string;
  readonly to: ChatView;
}) {
  return (
    <SidebarItem>
      <SidebarItem.Button
        active={active}
        className="h-6.5"
        render={<ChatLink to={to} />}
      >
        <SidebarItem.Icon>{icon}</SidebarItem.Icon>
        <SidebarItem.Label>{label}</SidebarItem.Label>
        {note === undefined ? (
          <SidebarItem.Slot variant="count">
            {count > 0 ? count : null}
          </SidebarItem.Slot>
        ) : (
          <SidebarItem.Slot variant="note">{note}</SidebarItem.Slot>
        )}
      </SidebarItem.Button>
    </SidebarItem>
  );
}
