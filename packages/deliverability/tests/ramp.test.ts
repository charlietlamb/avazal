import { describe, expect, test } from "bun:test";
import {
  type RampHistory,
  type RampSettings,
  rampPace,
  rampPlan,
  rampProgress,
} from "../src/domain/ramp";

const SETTINGS: RampSettings = {
  startPerDay: 20,
  weeklyGrowth: 1.2,
  weeks: 6,
  workdayStartHour: 9,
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

describe("rampPace", () => {
  test("under the day's budget there is nothing to say, at any hour", () => {
    const first = new Date("2026-10-06T10:00:00Z");
    expect(
      rampPace(
        history({ newContactSends: [first] }),
        new Date("2026-10-06T10:05:00Z")
      )
    ).toBeUndefined();
    expect(
      rampPace(history(), new Date("2026-10-09T23:30:00Z"))
    ).toBeUndefined();
  });

  test("the 21st new contact on day one is past the pace", () => {
    const sends = every("2026-10-05T08:00:00Z", 24, 20);
    expect(
      rampPace(
        history({ newContactSends: sends }),
        new Date("2026-10-05T15:59:00Z")
      )
    ).toEqual({ week: 1, weeks: 6, budgetToday: 20, usedToday: 20 });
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
      rampPace(
        history({ newContactSends: sends }),
        new Date("2026-11-16T10:00:00Z")
      )
    ).toBeUndefined();
  });
});

describe("rampProgress", () => {
  const MAILBOX = "ana@fund.example";
  const ENDS_ON = new Date("2026-11-16T09:00:00Z");

  test.each([
    {
      name: "mid-ramp, the next increase is the start of week two",
      overrides: {
        newContactSends: every("2026-10-07T08:00:00Z", 24, 3),
      },
      now: "2026-10-07T10:00:00Z",
      expected: {
        mailbox: MAILBOX,
        week: 1,
        weeks: 6,
        sentToday: 3,
        limitToday: 20,
        held: false,
        nextIncrease: { on: new Date("2026-10-12T08:00:00Z"), perDay: 24 },
        endsOn: ENDS_ON,
      },
    },
    {
      name: "an incident before the week boundary pushes the increase back",
      overrides: { lastIncidentAt: new Date("2026-10-09T09:00:00Z") },
      now: "2026-10-09T10:00:00Z",
      expected: {
        mailbox: MAILBOX,
        week: 1,
        weeks: 6,
        sentToday: 0,
        limitToday: 20,
        held: false,
        nextIncrease: { on: new Date("2026-10-16T08:00:00Z"), perDay: 24 },
        endsOn: ENDS_ON,
      },
    },
    {
      name: "a held week stays at the old budget until the hold ends",
      overrides: { lastIncidentAt: new Date("2026-10-11T12:00:00Z") },
      now: "2026-10-13T10:00:00Z",
      expected: {
        mailbox: MAILBOX,
        week: 2,
        weeks: 6,
        sentToday: 0,
        limitToday: 20,
        held: true,
        nextIncrease: { on: new Date("2026-10-18T08:00:00Z"), perDay: 24 },
        endsOn: ENDS_ON,
      },
    },
    {
      name: "the last week has no further increase",
      overrides: {},
      now: "2026-11-10T10:00:00Z",
      expected: {
        mailbox: MAILBOX,
        week: 6,
        weeks: 6,
        sentToday: 0,
        limitToday: 50,
        held: false,
        endsOn: ENDS_ON,
      },
    },
    {
      name: "an increase after the clocks change opens at local 9:00",
      overrides: {},
      now: "2026-10-23T10:00:00Z",
      expected: {
        mailbox: MAILBOX,
        week: 3,
        weeks: 6,
        sentToday: 0,
        limitToday: 29,
        held: false,
        nextIncrease: { on: new Date("2026-10-26T09:00:00Z"), perDay: 35 },
        endsOn: ENDS_ON,
      },
    },
  ])("$name", ({ overrides, now, expected }) => {
    expect(rampProgress(history(overrides), new Date(now), MAILBOX)).toEqual(
      expected
    );
  });

  test("a finished ramp reports no progress", () => {
    expect(
      rampProgress(history(), new Date("2026-11-16T10:00:00Z"), MAILBOX)
    ).toBeUndefined();
    expect(
      rampProgress(history(), new Date("2026-11-15T10:00:00Z"), MAILBOX)?.week
    ).toBe(6);
  });
});
