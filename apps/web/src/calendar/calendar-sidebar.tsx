import type { LocalDate } from "@avazal/schema/zoned-time";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import type { ReactNode } from "react";
import type { CalendarPlace } from "@/calendar/calendar-header";
import { MiniMonth } from "@/calendar/mini-month";
import { SidebarCalendars } from "@/calendar/sidebar-calendars";
import { PlusIcon } from "@/components/mail/nav-icons";
import { SidebarActionItem } from "@/components/mail/sidebar-nav-item";

export interface CalendarSidebarPanelProps extends CalendarPlace {
  readonly header: ReactNode;
  readonly onNewEvent: () => void;
  readonly onPlace: (place: CalendarPlace) => void;
  readonly today: LocalDate;
}

export function CalendarSidebarPanel({
  date,
  header,
  onNewEvent,
  onPlace,
  today,
  view,
}: CalendarSidebarPanelProps) {
  return (
    <div
      className="relative flex min-w-0 flex-1 flex-col pt-2 before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-border-subtle"
      data-design="calendar-sidebar"
    >
      <div className="titlebar flex h-9 shrink-0 items-center justify-between px-2">
        {header}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <SidebarMenu className="gap-px px-2 pt-1.5 pb-2">
          <SidebarActionItem
            design="nav-new-event"
            label="New event"
            marker={<PlusIcon />}
            onClick={onNewEvent}
            trailing={null}
          />
        </SidebarMenu>
        <MiniMonth date={date} onPlace={onPlace} today={today} view={view} />
        <div className="shrink-0 px-4">
          <div className="h-px bg-border-subtle" />
        </div>
        <SidebarCalendars />
      </div>
    </div>
  );
}
