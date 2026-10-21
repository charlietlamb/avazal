import { describe, expect, test } from "bun:test";
import {
  type Interval,
  TimeZone,
  type WeeklyRange,
} from "@avazal/schema/scheduling";
import { localDateTime, weekday } from "@avazal/schema/zoned-time";
import { FastCheck } from "effect";
import type { Busy } from "../src/domain/busy";
import { findFreeSlots } from "../src/domain/find-free-slots";
import { MINUTE } from "../src/domain/interval";
import { WEEKDAYS } from "../src/domain/weekly-range";

const DAYS = WEEKDAYS;
const QUARTER = 15 * MINUTE;
const DAY = 24 * 60 * MINUTE;
const ZONES = [
  "Europe/London",
  "America/New_York",
  "Asia/Tokyo",
  "Asia/Kolkata",
].map((name) => TimeZone.make(name));

/* Range edges inside 01:00 to 03:00 can land in a daylight-saving gap, where the wall time has no single instant. */
const edgeMinute = FastCheck.integer({ min: 0, max: 95 })
  .map((quarter) => quarter * 15)
  .filter((minute) => minute < 60 || minute >= 180);

const range = FastCheck.record({
  day: FastCheck.constantFrom(...DAYS),
  start: edgeMinute,
  end: edgeMinute,
}).filter((candidate) => candidate.start !== candidate.end);

const scenario = FastCheck.record({
  allowFocus: FastCheck.boolean(),
  bufferMinutes: FastCheck.integer({ min: 0, max: 6 }).map((n) => n * 5),
  busy: FastCheck.array(
    FastCheck.record({
      offset: FastCheck.integer({ min: -60, max: 14 * 24 * 12 }),
      length: FastCheck.integer({ min: 1, max: 48 }),
      weight: FastCheck.constantFrom<Busy["weight"]>(
        "hard",
        "focus",
        "hold",
        "soft"
      ),
    }),
    { maxLength: 30 }
  ),
  days: FastCheck.integer({ min: 1, max: 14 }),
  durationMinutes: FastCheck.constantFrom(15, 30, 45, 60, 90, 120),
  excludedDays: FastCheck.subarray([...DAYS]),
  focusBlocks: FastCheck.array(range, { maxLength: 3 }),
  holds: FastCheck.constantFrom<"busy" | "free">("busy", "free"),
  minimumNoticeMinutes: FastCheck.integer({ min: 0, max: 32 }).map(
    (n) => n * 15
  ),
  nowOffsetHours: FastCheck.integer({ min: -48, max: 72 }),
  start: FastCheck.integer({ min: 0, max: 2 * 365 * 96 }).map(
    (quarters) => Date.parse("2026-01-01T00:00Z") + quarters * QUARTER
  ),
  theirTimeZone: FastCheck.option(FastCheck.constantFrom(...ZONES), {
    nil: undefined,
  }),
  timeZone: FastCheck.constantFrom(...ZONES),
  workingHours: FastCheck.array(range, { minLength: 1, maxLength: 8 }),
});

type Scenario =
  typeof scenario extends FastCheck.Arbitrary<infer T> ? T : never;

const busyOf = (input: Scenario): Busy[] =>
  input.busy.map(({ offset, length, weight }) => {
    const start = input.start + offset * 5 * MINUTE;
    return { interval: { start, end: start + length * 5 * MINUTE }, weight };
  });

const solve = (input: Scenario, busy = busyOf(input)) =>
  findFreeSlots({
    busy,
    now: input.start + input.nowOffsetHours * 60 * MINUTE,
    request: {
      allowFocus: input.allowFocus,
      attendees: [],
      durationMinutes: input.durationMinutes,
      excludedDays: input.excludedDays,
      theirTimeZone: input.theirTimeZone,
      window: { start: input.start, end: input.start + input.days * DAY },
    },
    rules: {
      bufferMinutes: input.bufferMinutes,
      focusBlocks: input.focusBlocks,
      holds: input.holds,
      minimumNoticeMinutes: input.minimumNoticeMinutes,
      timeZone: input.timeZone,
      workingHours: input.workingHours,
    },
  });

const overlaps = (a: Interval, b: Interval) =>
  a.start < b.end && b.start < a.end;

const inWorkingHours = (
  at: number,
  timeZone: string,
  ranges: readonly WeeklyRange[]
) => {
  const local = localDateTime(new Date(at), timeZone);
  const today = DAYS[weekday(local)];
  const yesterday = DAYS[(weekday(local) + 6) % 7];
  const minute = local.hour * 60 + local.minute;
  return ranges.some((candidate) => {
    const overnight = candidate.end <= candidate.start;
    if (candidate.day === today) {
      return minute >= candidate.start && (overnight || minute < candidate.end);
    }
    return overnight && candidate.day === yesterday && minute < candidate.end;
  });
};

const quarters = (slot: Interval) =>
  Array.from(
    { length: (slot.end - slot.start) / QUARTER },
    (_, index) => slot.start + index * QUARTER
  );

const key = (slot: Interval) => `${slot.start}-${slot.end}`;

const check = (predicate: (input: Scenario) => boolean) =>
  FastCheck.assert(FastCheck.property(scenario, predicate), { numRuns: 300 });

describe("findFreeSlots properties", () => {
  test("no slot overlaps a hard busy interval plus buffers", () => {
    check((input) => {
      const pad = input.bufferMinutes * MINUTE;
      const blocking = busyOf(input)
        .filter(
          ({ weight }) =>
            weight === "hard" || (weight === "hold" && input.holds === "busy")
        )
        .map(({ interval }) => ({
          start: interval.start - pad,
          end: interval.end + pad,
        }));
      return solve(input).slots.every((slot) =>
        blocking.every((busy) => !overlaps(slot, busy))
      );
    });
  });

  test("every slot lies inside working hours in the user's zone", () => {
    check((input) =>
      solve(input).slots.every((slot) =>
        quarters(slot).every((at) =>
          inWorkingHours(at, input.timeZone, input.workingHours)
        )
      )
    );
  });

  test("every slot is exactly the requested duration on a 15 minute boundary", () => {
    check((input) =>
      solve(input).slots.every(
        (slot) =>
          slot.end - slot.start === input.durationMinutes * MINUTE &&
          slot.start % QUARTER === 0
      )
    );
  });

  test("adding a busy interval never adds a slot", () => {
    FastCheck.assert(
      FastCheck.property(
        scenario,
        FastCheck.integer({ min: 0, max: 14 * 24 * 12 }),
        FastCheck.integer({ min: 1, max: 48 }),
        (input, offset, length) => {
          const before = new Set(solve(input).slots.map(key));
          const start = input.start + offset * 5 * MINUTE;
          const extra: Busy = {
            interval: { start, end: start + length * 5 * MINUTE },
            weight: "hard",
          };
          return solve(input, [...busyOf(input), extra]).slots.every((slot) =>
            before.has(key(slot))
          );
        }
      ),
      { numRuns: 300 }
    );
  });

  test("no slot overlaps a rejected range", () => {
    check((input) => {
      const result = solve(input);
      return result.slots.every((slot) =>
        result.rejected.every(({ interval }) => !overlaps(slot, interval))
      );
    });
  });

  test("the slots and the rejected ranges are not both empty", () => {
    check((input) => {
      const result = solve(input);
      expect(result.slots.length + result.rejected.length).toBeGreaterThan(0);
      return true;
    });
  });
});
