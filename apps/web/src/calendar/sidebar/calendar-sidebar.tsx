import type { LocalDate } from "@avazal/schema/time/zoned-time";
import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import type { ReactNode } from "react";
import type { CalendarPlace } from "@/calendar/calendar-range";
import { MiniMonth } from "@/calendar/mini-month/mini-month";
import { SidebarCalendars } from "@/calendar/sidebar/sidebar-calendars";
import { PlusIcon } from "@/components/icons/app-icons";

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
    <PanelFrame.Sidebar data-design="calendar-sidebar">
      <div className="titlebar flex h-9 shrink-0 items-center justify-between px-2">
        {header}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <SidebarMenu className="gap-px px-2 pt-1.5 pb-2">
          <SidebarItem>
            <SidebarItem.Button
              data-design="nav-new-event"
              onClick={onNewEvent}
            >
              <SidebarItem.Icon>
                <PlusIcon />
              </SidebarItem.Icon>
              <SidebarItem.Label>New event</SidebarItem.Label>
            </SidebarItem.Button>
          </SidebarItem>
        </SidebarMenu>
        <MiniMonth date={date} onPlace={onPlace} today={today} view={view} />
        <div className="shrink-0 px-4">
          <div className="h-px bg-border-subtle" />
        </div>
        <SidebarCalendars />
      </div>
    </PanelFrame.Sidebar>
  );
}
