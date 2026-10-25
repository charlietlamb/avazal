import type { CalendarView } from "@avazal/schema/calendar-api";
import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import { SIDEBAR_ITEM } from "@/components/mail/sidebar-nav-item";

export function CalendarToggleRow({
  calendar,
  onToggle,
}: {
  readonly calendar: CalendarView;
  readonly onToggle: (id: string) => void;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        aria-pressed={calendar.selected}
        className={cn(
          SIDEBAR_ITEM,
          "[&_svg]:size-2.5 [&_svg]:text-background",
          calendar.selected ? "text-ink-body" : "text-ink-faint"
        )}
        data-design="calendar-toggle"
        onClick={() => onToggle(calendar.id)}
      >
        <span
          className={cn(
            "flex size-3.5 shrink-0 items-center justify-center rounded-tile",
            calendar.color === null && "text-ink-faint",
            calendar.selected ? "bg-current" : "inset-ring-2 inset-ring-current"
          )}
          style={
            calendar.color === null ? undefined : { color: calendar.color }
          }
        >
          {calendar.selected ? <CheckIcon weight="bold" /> : null}
        </span>
        <span className="flex-1 truncate">{calendar.summary}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
