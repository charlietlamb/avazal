import type { Interval } from "@avazal/schema/scheduling";
import { localDateTime } from "@avazal/schema/zoned-time";
import type { Busy } from "./busy";
import { blockingWeights } from "./find-free-slots";
import { covers, MINUTE, overlaps, QUARTER } from "./interval";
import type { SchedulingRules } from "./slot-request";
import {
  DEFAULT_WORKING_HOURS,
  expandWeekly,
  WEEKDAYS,
  weekdayOf,
} from "./weekly-range";

export interface RankInput {
  readonly busy: readonly Busy[];
  readonly limit: number;
  readonly rules: SchedulingRules;
  readonly slots: readonly Interval[];
  readonly theirTimeZone: string | undefined;
}

const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const scorer = ({ busy, rules, slots, theirTimeZone }: RankInput) => {
  const span = {
    start: Math.min(...slots.map((slot) => slot.start)),
    end: Math.max(...slots.map((slot) => slot.end)),
  };
  const meetings = busy
    .filter(({ weight }) => blockingWeights(rules).has(weight))
    .map(({ interval }) => interval);
  const near = rules.bufferMinutes * MINUTE + QUARTER;
  const theirHours = theirTimeZone
    ? expandWeekly(DEFAULT_WORKING_HOURS, span, theirTimeZone)
    : [];
  const ours = expandWeekly(
    rules.workingHours,
    { start: span.start, end: span.end + DAY },
    rules.timeZone
  );
  const workdays = new Set(rules.workingHours.map(({ day }) => day));
  const beforeWeekend = (slot: Interval) => {
    const shift = ours.find((range) => covers([range], slot));
    if (!shift || slot.end <= shift.end - HOUR) {
      return false;
    }
    const day = weekdayOf(shift.end - MINUTE, rules.timeZone);
    const next = ours.find((range) => range.start >= shift.end);
    if (next && weekdayOf(next.start, rules.timeZone) === day) {
      return false;
    }
    const index = WEEKDAYS.indexOf(day);
    return !workdays.has(WEEKDAYS[(index + 1) % 7] ?? "sunday");
  };
  return (slot: Interval) => {
    const adjacent = meetings.some(
      (meeting) =>
        (slot.start >= meeting.end && slot.start - meeting.end <= near) ||
        (meeting.start >= slot.end && meeting.start - slot.end <= near)
    );
    return (
      (adjacent ? 2 : 0) +
      (covers(theirHours, slot) ? 1 : 0) -
      (beforeWeekend(slot) ? 3 : 0)
    );
  };
};

const dayKey = (slot: Interval, timeZone: string) => {
  const { year, month, day } = localDateTime(new Date(slot.start), timeZone);
  return `${year}-${month}-${day}`;
};

export const rankSlots = (input: RankInput): readonly Interval[] => {
  if (input.slots.length === 0 || input.limit <= 0) {
    return [];
  }
  const score = scorer(input);
  const ordered = input.slots
    .map((slot) => ({
      day: dayKey(slot, input.rules.timeZone),
      score: score(slot),
      slot,
    }))
    .toSorted((a, b) => b.score - a.score || a.slot.start - b.slot.start);
  const picked: Interval[] = [];
  const days = new Set<string>();
  const take = (spread: boolean) => {
    for (const { day, slot } of ordered) {
      if (
        picked.length < input.limit &&
        !(spread && days.has(day)) &&
        !picked.some((other) => overlaps(other, slot))
      ) {
        picked.push(slot);
        days.add(day);
      }
    }
  };
  take(true);
  take(false);
  return picked;
};
