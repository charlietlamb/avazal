import type { LocalDate } from "@avazal/schema/zoned-time";
import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import type { CalendarWindow } from "@/calendar/calendar-layout";
import { CalendarList } from "@/calendar/calendar-list";
import { calendarsQuery } from "@/calendar/calendar-queries";
import {
  type CalendarView,
  calendarTitle,
  stepDate,
} from "@/calendar/calendar-range";
import { CalendarViewSwitch } from "@/calendar/calendar-view-switch";
import { FindTimesPopover } from "@/calendar/find-times-popover";

export interface CalendarPlace {
  readonly date: LocalDate;
  readonly view: CalendarView;
}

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
  window,
}: CalendarPlace & {
  readonly onPlace: (place: CalendarPlace) => void;
  readonly today: LocalDate;
  readonly window: CalendarWindow;
}) {
  const unit = VIEW_UNIT[view];
  const calendars = useQuery(calendarsQuery());
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-border border-b px-4">
      <h1 className="mr-1 font-semibold text-ink text-title tabular-nums leading-5">
        {calendarTitle(view, date)}
      </h1>
      <Button
        onClick={() => onPlace({ view, date: today })}
        size="mail"
        variant="line"
      >
        Today
      </Button>
      <span className="flex gap-0.5">
        <Button
          aria-label={`Previous ${unit}`}
          className="text-icon"
          onClick={() => onPlace({ view, date: stepDate(view, date, -1) })}
          size="mail-icon"
          variant="ghost"
        >
          <CaretLeftIcon />
        </Button>
        <Button
          aria-label={`Next ${unit}`}
          className="text-icon"
          onClick={() => onPlace({ view, date: stepDate(view, date, 1) })}
          size="mail-icon"
          variant="ghost"
        >
          <CaretRightIcon />
        </Button>
      </span>
      <div
        className={cn(
          "ml-auto flex items-center gap-2",
          calendars.isPending && "invisible"
        )}
      >
        <FindTimesPopover window={window} />
        <CalendarList />
        <CalendarViewSwitch
          onView={(next) => onPlace({ view: next, date })}
          view={view}
        />
      </div>
    </header>
  );
}
