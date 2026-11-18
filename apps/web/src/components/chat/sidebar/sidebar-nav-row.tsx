import { Badge } from "@avazal/ui/components/badge/badge";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatLink } from "@/components/chat/chat-link";
import { SidebarNoteTooltip } from "@/components/chat/sidebar/sidebar-note-tooltip";
import { badgeCount } from "@/lib/badge-count";

export function SidebarNavRow({
  active,
  alert = false,
  count,
  icon,
  label,
  note,
  to,
}: {
  readonly active: boolean;
  readonly alert?: boolean;
  readonly count: number;
  readonly icon: ReactNode;
  readonly label: string;
  readonly note?: string;
  readonly to: ChatView;
}) {
  const alerting = alert && count > 0;
  return (
    <SidebarItem>
      <SidebarNoteTooltip note={note}>
        <SidebarItem.Button
          active={active}
          className={cn("h-6.5", alerting && "font-semibold text-ink")}
          render={<ChatLink to={to} />}
        >
          <SidebarItem.Icon>{icon}</SidebarItem.Icon>
          <SidebarItem.Label>{label}</SidebarItem.Label>
          <SidebarItem.Slot variant="count">
            {count > 0 && alert ? (
              <Badge variant="count">{badgeCount(count)}</Badge>
            ) : null}
            {count > 0 && !alert ? count : null}
          </SidebarItem.Slot>
        </SidebarItem.Button>
      </SidebarNoteTooltip>
    </SidebarItem>
  );
}
