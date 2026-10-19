import { describe, expect, test } from "bun:test";
import {
  type RampHistory,
  type RampSettings,
  rampPlan,
  rampSlot,
} from "../src/domain/ramp";

const SETTINGS: RampSettings = {
  minGapMinutes: undefined,
  startPerDay: 20,
  weeklyGrowth: 1.2,
  weeks: 6,
  workdayStartHour: 9,
  workdayEndHour: 17,
  workingDays: [1, 2, 3, 4, 5],
};

const LONDON = "Europe/London";

const history = (overrides: Partial<RampHistory> = {}): RampHistory => ({
  lastIncidentAt: undefined,
  newContactSends: [],
  rampStart: new Date("2026-10-05T08:00:00Z"),
  settings: SETTINGS,
  timeZone: LONDON,
  ...overrides,
});

const every = (from: string, minutes: number, count: number) =>
  Array.from(
    { length: count },
    (_, index) => new Date(new Date(from).getTime() + index * minutes * 60_000)
  );

describe("rampSlot", () => {
  test("sends now inside working hours with room and spacing", () => {
    expect(
      rampSlot(history(), new Date("2026-10-06T10:00:00Z"))
    ).toBeUndefined();
  });

  test("the 21st new contact on day one waits for the next working day", () => {
    const sends = every("2026-10-05T08:00:00Z", 24, 20);
    expect(
      rampSlot(
        history({ newContactSends: sends }),
        new Date("2026-10-05T15:59:00Z")
      )
    ).toEqual(new Date("2026-10-06T08:00:00Z"));
  });

  test("no bursts: a second send waits out the spacing", () => {
    const first = new Date("2026-10-06T10:00:00Z");
    expect(
      rampSlot(
        history({ newContactSends: [first] }),
        new Date("2026-10-06T10:05:00Z")
      )
    ).toEqual(new Date("2026-10-06T10:24:00Z"));
  });

  test("evenings and weekends move to the next opening", () => {
    expect(rampSlot(history(), new Date("2026-10-09T18:30:00Z"))).toEqual(
      new Date("2026-10-12T08:00:00Z")
    );
  });

  test("the budget grows about 20 percent a week across the week boundary", () => {
    const plan = (now: string) => rampPlan(history(), new Date(now));
    expect(
      [
        plan("2026-10-09T10:00:00Z"),
        plan("2026-10-12T10:00:00Z"),
        plan("2026-10-19T10:00:00Z"),
        plan("2026-11-09T10:00:00Z"),
      ].map(({ week, budgetToday }) => [week, budgetToday])
    ).toEqual([
      [1, 20],
      [2, 24],
      [3, 29],
      [6, 50],
    ]);
  });

  test("a recent bounce holds the budget flat for 7 days", () => {
    const held = history({
      lastIncidentAt: new Date("2026-10-11T12:00:00Z"),
    });
    expect(rampPlan(held, new Date("2026-10-13T10:00:00Z")).budgetToday).toBe(
      20
    );
    expect(rampPlan(held, new Date("2026-10-19T10:00:00Z")).budgetToday).toBe(
      29
    );
  });

  test("after 6 weeks the ramp is done", () => {
    const sends = every("2026-11-16T09:00:00Z", 1, 80);
    expect(
      rampSlot(
        history({ newContactSends: sends }),
        new Date("2026-11-16T10:00:00Z")
      )
    ).toBeUndefined();
  });

  test("working hours follow local time across the DST change", () => {
    const sends = every("2026-10-23T08:00:00Z", 16, 29);
    expect(
      rampSlot(
        history({ newContactSends: sends }),
        new Date("2026-10-23T15:59:00Z")
      )
    ).toEqual(new Date("2026-10-26T09:00:00Z"));
  });
});
