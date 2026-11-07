import type { CalendarEventView } from "@avazal/schema/calendar/api";
import type { WeeklyRange } from "@avazal/schema/calendar/scheduling";
import {
  type LocalDate,
  localDateKey,
  localDateTime,
} from "@avazal/schema/time/zoned-time";
import { HOUR_HEIGHT } from "@/calendar/calendar-scale";
import { localToday, timedBlocks } from "@/calendar/layout/calendar-layout";

const DAY_MINUTES = 24 * 60;
const DEFAULT_START = 8 * 60;
const LEAD_MINUTES = 30;
const NOW_FRACTION = 1 / 3;
const LABEL_ROOM = 12;

export const workingStart = (hours: readonly WeeklyRange[]) =>
  hours.length === 0
    ? DEFAULT_START
    : Math.min(...hours.map(({ start }) => start));

export const openingMinutes = ({
  nowMinutes,
  starts,
  viewMinutes,
  workStart = DEFAULT_START,
}: {
  readonly nowMinutes: number | null;
  readonly starts: readonly number[];
  readonly viewMinutes: number;
  readonly workStart?: number;
}) => {
  const base = Math.max(
    0,
    Math.min(workStart, ...starts.map((at) => at - LEAD_MINUTES))
  );
  const outside =
    nowMinutes !== null &&
    (nowMinutes < base || nowMinutes > base + viewMinutes);
  return outside ? Math.max(0, nowMinutes - viewMinutes * NOW_FRACTION) : base;
};

export interface OpeningPlace {
  readonly days: readonly LocalDate[];
  readonly events: readonly CalendarEventView[];
  readonly now?: Date;
  readonly timeZone: string;
  readonly workStart?: number;
}

const nowInView = ({ days, now, timeZone }: OpeningPlace) => {
  if (now === undefined) {
    return null;
  }
  const key = localDateKey(localToday(now, timeZone));
  if (!days.some((day) => localDateKey(day) === key)) {
    return null;
  }
  const { hour, minute } = localDateTime(now, timeZone);
  return hour * 60 + minute;
};

export const openingTop = (place: OpeningPlace, viewHeight: number) => {
  const starts = place.days.flatMap((day) =>
    timedBlocks(place.events, day, place.timeZone).map(
      ({ top }) => top * DAY_MINUTES
    )
  );
  const minutes = openingMinutes({
    nowMinutes: nowInView(place),
    starts,
    viewMinutes: (viewHeight / HOUR_HEIGHT) * 60,
    workStart: place.workStart,
  });
  return Math.max(0, (minutes / 60) * HOUR_HEIGHT - LABEL_ROOM);
};
