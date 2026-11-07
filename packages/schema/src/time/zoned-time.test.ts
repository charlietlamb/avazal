import { describe, expect, test } from "bun:test";
import { localDateTime, zonedInstant } from "./zoned-time";

const iso = (at: Date) => at.toISOString();
const wall = (at: string, timeZone: string) =>
  localDateTime(new Date(at), timeZone);

describe("localDateTime", () => {
  test("reads London wall time either side of the spring and autumn changes", () => {
    expect([
      wall("2026-03-29T00:59:00Z", "Europe/London"),
      wall("2026-03-29T01:00:00Z", "Europe/London"),
      wall("2026-10-25T00:30:00Z", "Europe/London"),
      wall("2026-10-25T01:30:00Z", "Europe/London"),
    ]).toEqual([
      { year: 2026, month: 3, day: 29, hour: 0, minute: 59 },
      { year: 2026, month: 3, day: 29, hour: 2, minute: 0 },
      { year: 2026, month: 10, day: 25, hour: 1, minute: 30 },
      { year: 2026, month: 10, day: 25, hour: 1, minute: 30 },
    ]);
  });

  test("crosses midnight and the year boundary in the viewer's zone", () => {
    expect([
      wall("2026-12-31T23:59:00Z", "Europe/London"),
      wall("2027-01-01T04:30:00Z", "America/New_York"),
      wall("2027-01-01T05:00:00Z", "America/New_York"),
    ]).toEqual([
      { year: 2026, month: 12, day: 31, hour: 23, minute: 59 },
      { year: 2026, month: 12, day: 31, hour: 23, minute: 30 },
      { year: 2027, month: 1, day: 1, hour: 0, minute: 0 },
    ]);
  });
});

describe("zonedInstant", () => {
  test("moves a wall time inside the spring gap forward by the gap", () => {
    expect([
      iso(
        zonedInstant(
          { year: 2026, month: 3, day: 29, hour: 1, minute: 30 },
          "Europe/London"
        )
      ),
      iso(
        zonedInstant(
          { year: 2026, month: 3, day: 8, hour: 2, minute: 30 },
          "America/New_York"
        )
      ),
    ]).toEqual(["2026-03-29T01:30:00.000Z", "2026-03-08T07:30:00.000Z"]);
  });

  test("picks the earlier instant for a wall time repeated in autumn", () => {
    expect([
      iso(
        zonedInstant(
          { year: 2026, month: 10, day: 25, hour: 1, minute: 30 },
          "Europe/London"
        )
      ),
      iso(
        zonedInstant(
          { year: 2026, month: 11, day: 1, hour: 1, minute: 30 },
          "America/New_York"
        )
      ),
      iso(
        zonedInstant(
          { year: 2026, month: 4, day: 5, hour: 3, minute: 0 },
          "Pacific/Chatham"
        )
      ),
    ]).toEqual([
      "2026-10-25T00:30:00.000Z",
      "2026-11-01T05:30:00.000Z",
      "2026-04-04T13:15:00.000Z",
    ]);
  });

  test("lands on local midnight at the year boundary", () => {
    expect(
      iso(
        zonedInstant(
          { year: 2027, month: 1, day: 1, hour: 0, minute: 0 },
          "America/New_York"
        )
      )
    ).toBe("2027-01-01T05:00:00.000Z");
  });
});
