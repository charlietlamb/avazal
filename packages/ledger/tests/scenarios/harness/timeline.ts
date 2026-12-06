import { Clock, Duration, Effect } from "effect";

const DAY = Duration.toMillis(Duration.days(1));
const HOUR = Duration.toMillis(Duration.hours(1));
const MINUTE = Duration.toMillis(Duration.minutes(1));

const SPAN_DAYS = 14;

export const startOf = Effect.map(
  Clock.currentTimeMillis,
  (now) => Math.floor(now / DAY) * DAY - SPAN_DAYS * DAY
);

export interface When {
  readonly day: number;
  readonly hour?: number;
  readonly minute?: number;
}

export const daysAgo = (days: number): When => ({ day: SPAN_DAYS - days });

const millisAt = (start: number, when: When) =>
  start +
  when.day * DAY +
  (when.hour ?? 10) * HOUR +
  (when.minute ?? 0) * MINUTE;

export const isoAt = (start: number, when: When) =>
  new Date(millisAt(start, when)).toISOString();

export const slackTsAt = (start: number, when: When, tick: number) =>
  `${Math.floor(millisAt(start, when) / 1000)}.${String(tick).padStart(6, "0")}`;
