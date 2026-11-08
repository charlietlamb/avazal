import { describe, expect, test } from "bun:test";
import type { SlotRequest } from "@avazal/schema/calendar/scheduling";
import type { Busy } from "../../src/domain/busy";
import { findFreeSlots } from "../../src/domain/find-free-slots";
import type { SchedulingRules } from "../../src/domain/scheduling-rules";
import {
  at,
  clock,
  hours,
  NOW,
  REQUEST,
  RULES,
  span,
  stamp,
  zone,
} from "../support";

const find = ({
  busy = [],
  now = NOW,
  request = {},
  rules = {},
}: {
  busy?: Busy[];
  now?: number;
  request?: Partial<SlotRequest>;
  rules?: Partial<SchedulingRules>;
}) =>
  findFreeSlots({
    busy,
    now,
    request: { ...REQUEST, ...request },
    rules: { ...RULES, ...rules },
  });

const clocks = (result: ReturnType<typeof find>) =>
  result.slots.map((slot) => clock(slot.start));

const stamps = (result: ReturnType<typeof find>) =>
  result.slots.map((slot) => stamp(slot.start));

const reasons = (result: ReturnType<typeof find>) =>
  result.rejected.map(({ interval, reason }) => [
    reason,
    clock(interval.start),
    clock(interval.end),
  ]);

const meeting = (
  from: string,
  to: string,
  weight: Busy["weight"] = "hard"
) => ({
  interval: span(`2026-11-02T${from}Z`, `2026-11-02T${to}Z`),
  weight,
});

describe("findFreeSlots", () => {
  test("a 9 to 17 day with a 10 to 11 meeting and a 10 minute buffer", () => {
    const result = find({
      busy: [meeting("10:00", "11:00")],
      rules: { bufferMinutes: 10 },
    });
    expect(clocks(result)).toEqual([
      "11:15",
      "11:30",
      "11:45",
      "12:00",
      "12:15",
      "12:30",
      "12:45",
      "13:00",
      "13:15",
      "13:30",
      "13:45",
      "14:00",
      "14:15",
      "14:30",
      "14:45",
      "15:00",
      "15:15",
      "15:30",
      "15:45",
      "16:00",
    ]);
    expect(reasons(result)).toEqual([
      ["outsideHours", "00:00", "09:00"],
      ["buffer", "09:50", "10:00"],
      ["busy", "10:00", "11:00"],
      ["buffer", "11:00", "11:10"],
      ["outsideHours", "17:00", "00:00"],
    ]);
  });

  test("minimum notice removes slots before 4 hours from now", () => {
    const result = find({
      now: at("2026-11-02T10:20Z"),
      rules: { minimumNoticeMinutes: 240 },
    });
    expect(clocks(result)).toEqual([
      "14:30",
      "14:45",
      "15:00",
      "15:15",
      "15:30",
      "15:45",
      "16:00",
    ]);
    expect(reasons(result)).toEqual([
      ["notice", "00:00", "14:20"],
      ["outsideHours", "17:00", "00:00"],
    ]);
  });

  test("an excluded Tuesday has no slots and says why", () => {
    const result = find({
      request: {
        durationMinutes: 480,
        excludedDays: ["tuesday"],
        window: span("2026-11-02T00:00Z", "2026-11-05T00:00Z"),
      },
    });
    expect(stamps(result)).toEqual(["2026-11-02T09:00", "2026-11-04T09:00"]);
    expect(
      result.rejected
        .filter(({ reason }) => reason === "excludedDay")
        .map(({ interval }) => [stamp(interval.start), stamp(interval.end)])
    ).toEqual([["2026-11-03T00:00", "2026-11-04T00:00"]]);
  });

  test("an excluded day is read in the other side's time zone", () => {
    const result = find({
      request: {
        durationMinutes: 360,
        excludedDays: ["tuesday"],
        theirTimeZone: zone("Asia/Tokyo"),
      },
    });
    expect(clocks(result)).toEqual(["09:00"]);
    expect(reasons(result)).toEqual([
      ["outsideHours", "00:00", "09:00"],
      ["excludedDay", "15:00", "00:00"],
    ]);
  });

  test("an all-day out-of-office blocks the whole working day", () => {
    const result = find({
      busy: [
        {
          interval: span("2026-11-03T00:00Z", "2026-11-04T00:00Z"),
          weight: "hard",
        },
      ],
      request: {
        durationMinutes: 480,
        window: span("2026-11-02T00:00Z", "2026-11-05T00:00Z"),
      },
    });
    expect(stamps(result)).toEqual(["2026-11-02T09:00", "2026-11-04T09:00"]);
    expect(
      result.rejected
        .filter(({ reason }) => reason === "busy")
        .map(({ interval }) => [stamp(interval.start), stamp(interval.end)])
    ).toEqual([["2026-11-03T09:00", "2026-11-03T17:00"]]);
  });

  test("a focus block hides slots unless allowFocus", () => {
    const rules = {
      focusBlocks: [{ day: "monday" as const, start: 540, end: 660 }],
      workingHours: hours(["monday"], 9, 13),
    };
    const request = { durationMinutes: 120 };
    const hidden = find({ request, rules });
    expect(clocks(hidden)).toEqual(["11:00"]);
    expect(reasons(hidden)).toEqual([
      ["outsideHours", "00:00", "09:00"],
      ["focus", "09:00", "11:00"],
      ["outsideHours", "13:00", "00:00"],
    ]);
    expect(
      clocks(find({ request: { ...request, allowFocus: true }, rules }))
    ).toEqual([
      "09:00",
      "09:15",
      "09:30",
      "09:45",
      "10:00",
      "10:15",
      "10:30",
      "10:45",
      "11:00",
    ]);
  });

  test("a focus-time event hides slots the same way", () => {
    const result = find({
      busy: [meeting("09:00", "11:00", "focus")],
      request: { durationMinutes: 120 },
      rules: { workingHours: hours(["monday"], 9, 13) },
    });
    expect(clocks(result)).toEqual(["11:00"]);
  });

  test("a free event does not block, a busy one does", () => {
    const options = {
      request: { durationMinutes: 180 },
      rules: { workingHours: hours(["monday"], 9, 12) },
    };
    expect(
      clocks(find({ ...options, busy: [meeting("10:00", "11:00", "soft")] }))
    ).toEqual(["09:00"]);
    expect(
      clocks(find({ ...options, busy: [meeting("10:00", "11:00", "hard")] }))
    ).toEqual([]);
  });

  test("a hold blocks only when holds are shown as busy", () => {
    const options = {
      busy: [meeting("10:00", "11:00", "hold")],
      request: { durationMinutes: 180 },
    };
    const workingHours = hours(["monday"], 9, 12);
    expect(
      clocks(find({ ...options, rules: { holds: "free", workingHours } }))
    ).toEqual(["09:00"]);
    const busy = find({ ...options, rules: { holds: "busy", workingHours } });
    expect(clocks(busy)).toEqual([]);
    expect(reasons(busy)).toContainEqual(["busy", "10:00", "11:00"]);
  });

  test("the October daylight-saving Sunday in Europe/London keeps local hours", () => {
    const result = find({
      now: at("2026-10-01T00:00Z"),
      request: {
        durationMinutes: 480,
        window: span("2026-10-23T23:00Z", "2026-10-26T00:00Z"),
      },
      rules: { workingHours: hours(["saturday", "sunday"], 9, 17) },
    });
    expect(stamps(result)).toEqual(["2026-10-24T08:00", "2026-10-25T09:00"]);
  });

  test("the March daylight-saving Sunday in America/New_York keeps local hours", () => {
    const result = find({
      request: {
        durationMinutes: 480,
        window: span("2027-03-13T05:00Z", "2027-03-15T04:00Z"),
      },
      rules: {
        timeZone: zone("America/New_York"),
        workingHours: hours(["saturday", "sunday"], 9, 17),
      },
    });
    expect(stamps(result)).toEqual(["2027-03-13T14:00", "2027-03-14T13:00"]);
  });

  test("working hours that cross midnight run into the next day", () => {
    const result = find({
      request: {
        durationMinutes: 240,
        window: span("2026-11-06T00:00Z", "2026-11-08T00:00Z"),
      },
      rules: { workingHours: [{ day: "friday", start: 1320, end: 120 }] },
    });
    expect(stamps(result)).toEqual(["2026-11-06T22:00"]);
  });

  test("an overnight range across the spring-forward night is an hour shorter", () => {
    const options = {
      rules: {
        timeZone: zone("America/New_York"),
        workingHours: [{ day: "saturday" as const, start: 1320, end: 240 }],
      },
      window: span("2027-03-13T05:00Z", "2027-03-15T04:00Z"),
    };
    const fits = find({
      request: { durationMinutes: 300, window: options.window },
      rules: options.rules,
    });
    expect(
      fits.slots.map((slot) => [stamp(slot.start), stamp(slot.end)])
    ).toEqual([["2027-03-14T03:00", "2027-03-14T08:00"]]);
    expect(
      stamps(
        find({
          request: { durationMinutes: 360, window: options.window },
          rules: options.rules,
        })
      )
    ).toEqual([]);
  });
  test("working hours that end in the repeated fall-back hour run to its second pass", () => {
    const result = find({
      now: at("2026-10-01T00:00Z"),
      request: {
        durationMinutes: 270,
        window: span("2026-10-24T00:00Z", "2026-10-26T00:00Z"),
      },
      rules: { workingHours: [{ day: "saturday", start: 1320, end: 90 }] },
    });
    expect(stamps(result)).toEqual(["2026-10-24T21:00"]);
  });
});
