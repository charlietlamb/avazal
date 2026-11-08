import type { LocalDate } from "@avazal/schema/time/zoned-time";
import { Button } from "@avazal/ui/components/buttons/button";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { cn } from "@avazal/ui/lib/utils";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { calendarsQuery } from "@/calendar/calendar-queries";
import {
  type CalendarPlace,
  type CalendarView,
  calendarTitle,
  stepDate,
} from "@/calendar/calendar-range";
import { useEventSelection } from "@/calendar/events/event-selection";
import { CalendarViewSwitch } from "@/calendar/layout/calendar-view-switch";
import { CalendarList } from "@/calendar/sidebar/calendar-list";

const VIEW_UNIT: Record<CalendarView, string> = {
  day: "day",
  week: "week",
  month: "month",
};

export function CalendarHeader({
  date,
  onPlace,
  today,
  view,
}: CalendarPlace & {
  readonly onPlace: (place: CalendarPlace) => void;
  readonly today: LocalDate;
}) {
  const unit = VIEW_UNIT[view];
  const calendars = useQuery(calendarsQuery());
  const selection = useEventSelection();
  return (
    <HeaderBar size="lg">
      <Button
        onClick={() => onPlace({ view, date: today })}
        size="mail"
        variant="line"
      >
        Today
      </Button>
      <span className="flex gap-0.5">
        <IconButton
          aria-label={`Previous ${unit}`}
          className="text-icon"
          look="mail"
          onClick={() => onPlace({ view, date: stepDate(view, date, -1) })}
        >
          <CaretLeftIcon />
        </IconButton>
        <IconButton
          aria-label={`Next ${unit}`}
          className="text-icon"
          look="mail"
          onClick={() => onPlace({ view, date: stepDate(view, date, 1) })}
        >
          <CaretRightIcon />
        </IconButton>
      </span>
      <HeaderBar.Title
        className="ml-1 whitespace-nowrap tabular-nums"
        render={(props) => <h1 {...props} />}
      >
        {calendarTitle(view, date)}
      </HeaderBar.Title>
      <HeaderBar.Actions
        className={cn("ml-auto gap-2", calendars.isPending && "invisible")}
      >
        {selection?.selected ? null : <CalendarList />}
        <CalendarViewSwitch
          onView={(next) => onPlace({ view: next, date })}
          view={view}
        />
      </HeaderBar.Actions>
    </HeaderBar>
  );
}
