import type { FakeEvent, FakeEventTime } from "./calendar-state";

const DAY_MS = 86_400_000;
const MAX_INSTANCES = 400;
const RRULE = /^RRULE:(.*)$/;
const ISO_SEPARATORS = /[-:]/g;
const ISO_MILLIS = /\.\d{3}/;
const RRULE_UNTIL = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z)?$/;

export const startMillis = (time: FakeEventTime) =>
  "date" in time
    ? Date.parse(`${time.date}T00:00:00Z`)
    : Date.parse(time.dateTime);

const shift = (time: FakeEventTime, offset: number): FakeEventTime => {
  if ("date" in time) {
    return {
      date: new Date(startMillis(time) + offset).toISOString().slice(0, 10),
    };
  }
  const shifted = new Date(Date.parse(time.dateTime) + offset)
    .toISOString()
    .replace(".000Z", "Z");
  return time.timeZone === undefined
    ? { dateTime: shifted }
    : { dateTime: shifted, timeZone: time.timeZone };
};

const instanceSuffix = (time: FakeEventTime) => {
  const iso = new Date(startMillis(time)).toISOString();
  const compact = iso.replace(ISO_SEPARATORS, "").replace(ISO_MILLIS, "");
  return "date" in time ? compact.slice(0, 8) : compact;
};

export interface Occurrence {
  readonly end: FakeEventTime;
  readonly event: FakeEvent;
  readonly id: string;
  readonly recurring: boolean;
  readonly start: FakeEventTime;
}

const rule = (recurrence: readonly string[] | undefined, to: number) => {
  const line = recurrence
    ?.map((entry) => entry.match(RRULE)?.[1])
    .find(Boolean);
  if (line === undefined) {
    return;
  }
  const parts = new Map(
    line.split(";").map((part) => part.split("=") as [string, string])
  );
  const unit = parts.get("FREQ") === "DAILY" ? DAY_MS : 7 * DAY_MS;
  const until = parts.get("UNTIL");
  return {
    step: unit * Math.max(1, Number(parts.get("INTERVAL")) || 1),
    count: Number(
      parts.get("COUNT") ??
        (Number.isFinite(to) ? Number.POSITIVE_INFINITY : MAX_INSTANCES)
    ),
    until:
      until === undefined
        ? Number.POSITIVE_INFINITY
        : Date.parse(
            until.replace(
              RRULE_UNTIL,
              (_, y, m, d, hh = "23", mm = "59", ss = "59") =>
                `${y}-${m}-${d}T${hh}:${mm}:${ss}Z`
            )
          ),
  };
};

export const occurrences = (
  event: FakeEvent,
  expand: boolean,
  to = Number.POSITIVE_INFINITY
): Occurrence[] => {
  const recurrence = rule(event.recurrence, to);
  if (!(expand && recurrence)) {
    return [
      {
        event,
        id: event.id,
        start: event.start,
        end: event.end,
        recurring: false,
      },
    ];
  }
  const first = startMillis(event.start);
  const found: Occurrence[] = [];
  for (let index = 0; index < recurrence.count; index += 1) {
    const offset = index * recurrence.step;
    if (first + offset > recurrence.until || first + offset >= to) {
      break;
    }
    const start = shift(event.start, offset);
    found.push({
      event,
      id: `${event.id}_${instanceSuffix(start)}`,
      start,
      end: shift(event.end, offset),
      recurring: true,
    });
  }
  return found;
};
