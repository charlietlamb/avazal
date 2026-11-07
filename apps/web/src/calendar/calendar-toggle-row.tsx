import type { CalendarView } from "@avazal/schema/calendar/api";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";

export function CalendarToggleRow({
  calendar,
  onToggle,
}: {
  readonly calendar: CalendarView;
  readonly onToggle: (id: string) => void;
}) {
  return (
    <SidebarItem>
      <SidebarItem.Button
        aria-pressed={calendar.selected}
        className={cn(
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
        <SidebarItem.Label>{calendar.summary}</SidebarItem.Label>
      </SidebarItem.Button>
    </SidebarItem>
  );
}
