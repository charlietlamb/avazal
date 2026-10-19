import {
  addDays,
  type LocalDate,
  localDateTime,
} from "@avazal/schema/zoned-time";

const format = (
  at: Date,
  options: Intl.DateTimeFormatOptions,
  timeZone: string
) => new Intl.DateTimeFormat("en-US", { ...options, timeZone }).format(at);

const clock = (at: Date, timeZone: string) =>
  format(at, { hour: "numeric", minute: "2-digit", hour12: true }, timeZone);

const day = (at: Date, timeZone: string) =>
  format(at, { weekday: "short", month: "short", day: "numeric" }, timeZone);

const zone = (at: Date, timeZone: string) =>
  format(at, { timeZoneName: "short" }, timeZone).split(" ").at(-1) ?? "";

const sameDay = (left: LocalDate, right: LocalDate) =>
  left.year === right.year &&
  left.month === right.month &&
  left.day === right.day;

const relativeDay = (at: Date, now: Date, timeZone: string) => {
  const target = localDateTime(at, timeZone);
  const today = localDateTime(now, timeZone);
  if (sameDay(target, today)) {
    return "today";
  }
  return sameDay(target, addDays(today, 1)) ? "tomorrow" : day(at, timeZone);
};

export const scheduledFor = (at: Date, now: Date, timeZone: string) =>
  `${relativeDay(at, now, timeZone)} at ${clock(at, timeZone)}`;

export const presetTime = (at: Date, now: Date, timeZone: string) =>
  sameDay(localDateTime(at, timeZone), localDateTime(now, timeZone))
    ? clock(at, timeZone)
    : `${format(at, { weekday: "short" }, timeZone)} ${clock(at, timeZone)}`;

export const sendsAt = (at: Date, timeZone: string) =>
  `Sends ${day(at, timeZone)} at ${clock(at, timeZone)} ${zone(at, timeZone)}`;
