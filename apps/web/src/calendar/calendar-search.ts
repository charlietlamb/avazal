import { type LocalDate, localDateKey } from "@avazal/schema/zoned-time";
import type { CalendarPlace } from "@/calendar/calendar-header";
import { localDateFromKey } from "@/calendar/calendar-layout";
import { type CalendarView, isCalendarView } from "@/calendar/calendar-range";

const DEFAULT_VIEW: CalendarView = "week";

export interface CalendarSearch {
  readonly date?: string;
  readonly event?: string;
  readonly view?: CalendarView;
}

export interface CalendarSearchInput {
  readonly date?: unknown;
  readonly event?: unknown;
  readonly view?: unknown;
  readonly week?: unknown;
}

const dateKey = (value: unknown) =>
  typeof value === "string" && localDateFromKey(value) ? value : undefined;

export const validateCalendarSearch = (
  search: CalendarSearchInput
): CalendarSearch => {
  const date = dateKey(search.date) ?? dateKey(search.week);
  const view = isCalendarView(search.view) ? search.view : undefined;
  const event =
    typeof search.event === "string" && search.event !== ""
      ? search.event
      : undefined;
  return {
    ...(date === undefined ? {} : { date }),
    ...(view === undefined || view === DEFAULT_VIEW ? {} : { view }),
    ...(date === undefined || event === undefined ? {} : { event }),
  };
};

export const eventSearch = (
  date: LocalDate,
  event: string
): CalendarSearch => ({ date: localDateKey(date), event, view: "day" });

export const calendarPlace = (
  search: CalendarSearch,
  today: LocalDate
): CalendarPlace => ({
  date:
    (search.date === undefined ? undefined : localDateFromKey(search.date)) ??
    today,
  view: search.view ?? DEFAULT_VIEW,
});

export const placeSearch = (
  place: CalendarPlace,
  today: LocalDate
): CalendarSearch => {
  const date = localDateKey(place.date);
  return {
    ...(date === localDateKey(today) ? {} : { date }),
    ...(place.view === DEFAULT_VIEW ? {} : { view: place.view }),
  };
};
