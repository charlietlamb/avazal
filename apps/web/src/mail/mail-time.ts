import { DateTime } from "effect";

const TIME_ZONE = "UTC";
const PERIOD_SUFFIX = /\s?[AP]M$/;

const formatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, ...options });

const CLOCK = formatter({ hour: "numeric", minute: "2-digit", hour12: true });
const DAY = formatter({ month: "short", day: "numeric" });
const WEEKDAY = formatter({ weekday: "short" });
const DAY_OF_MONTH = formatter({ day: "numeric" });

const toDate = (at: DateTime.Utc) => DateTime.toDate(at);

const isSameDay = (left: DateTime.Utc, right: DateTime.Utc) =>
  DateTime.formatIsoDateUtc(left) === DateTime.formatIsoDateUtc(right);

const clockWithPeriod = (at: DateTime.Utc) => CLOCK.format(toDate(at));

const clock = (at: DateTime.Utc) =>
  clockWithPeriod(at).replace(PERIOD_SUFFIX, "");

const shortDay = (at: DateTime.Utc) => DAY.format(toDate(at));

export const listTime = (at: DateTime.Utc, now: DateTime.Utc) =>
  isSameDay(at, now) ? clock(at) : shortDay(at);

export const messageTime = (at: DateTime.Utc, now: DateTime.Utc) =>
  isSameDay(at, now) ? clockWithPeriod(at) : shortDay(at);

export const weekdayClock = (at: DateTime.Utc) =>
  `${WEEKDAY.format(toDate(at))} ${clock(at)}`;

export const weekday = (at: DateTime.Utc) => WEEKDAY.format(toDate(at));

export const daysBetween = (from: DateTime.Utc, to: DateTime.Utc) =>
  Math.floor(DateTime.distance(from, to) / 86_400_000);

export const dayRange = (from: DateTime.Utc, to: DateTime.Utc) =>
  DAY.format(toDate(from)) === DAY.format(toDate(to))
    ? shortDay(from)
    : `${shortDay(from)} – ${DAY_OF_MONTH.format(toDate(to))}`;

const atNine = (at: DateTime.Utc) =>
  DateTime.setPartsUtc(at, { hours: 9, minutes: 0, seconds: 0, millis: 0 });

export const tomorrowMorning = (now: DateTime.Utc) =>
  atNine(DateTime.add(now, { days: 1 }));

export const nextWeekMorning = (now: DateTime.Utc) => {
  const daysToMonday = (8 - DateTime.getPartUtc(now, "weekDay")) % 7 || 7;
  return atNine(DateTime.add(now, { days: daysToMonday }));
};
