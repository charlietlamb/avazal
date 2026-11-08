import type { Interval } from "@avazal/schema/calendar/scheduling";

export const MINUTE = 60_000;

export const QUARTER = 15 * MINUTE;

export const HOUR = 60 * MINUTE;

export const DAY = 24 * HOUR;

export const overlaps = (a: Interval, b: Interval) =>
  a.start < b.end && b.start < a.end;

export const merge = (intervals: readonly Interval[]): Interval[] => {
  const sorted = intervals
    .filter((candidate) => candidate.end > candidate.start)
    .toSorted((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const next of sorted) {
    const last = merged.at(-1);
    if (last && next.start <= last.end) {
      merged[merged.length - 1] = {
        start: last.start,
        end: Math.max(last.end, next.end),
      };
    } else {
      merged.push(next);
    }
  }
  return merged;
};

export const intersect = (
  a: readonly Interval[],
  b: readonly Interval[]
): Interval[] =>
  merge(
    a.flatMap((left) =>
      b
        .filter((right) => overlaps(left, right))
        .map((right) => ({
          start: Math.max(left.start, right.start),
          end: Math.min(left.end, right.end),
        }))
    )
  );

export const subtract = (
  from: readonly Interval[],
  minus: readonly Interval[]
): Interval[] => {
  const cuts = merge(minus);
  return merge(from).flatMap((range) => {
    const parts: Interval[] = [];
    let cursor = range.start;
    for (const cut of cuts) {
      if (cut.end <= cursor || cut.start >= range.end) {
        continue;
      }
      if (cut.start > cursor) {
        parts.push({ start: cursor, end: cut.start });
      }
      cursor = Math.max(cursor, cut.end);
    }
    if (cursor < range.end) {
      parts.push({ start: cursor, end: range.end });
    }
    return parts;
  });
};

export const padded = (intervals: readonly Interval[], by: number) =>
  intervals.map(({ start, end }) => ({ start: start - by, end: end + by }));

export const covers = (ranges: readonly Interval[], slot: Interval) =>
  ranges.some((range) => range.start <= slot.start && slot.end <= range.end);
