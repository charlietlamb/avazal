import { describe, expect, test } from "bun:test";
import type { Busy } from "../../src/domain/busy";
import { MINUTE } from "../../src/domain/interval";
import { rankSlots } from "../../src/domain/rank-slots";
import { at, RULES, span, stamp } from "../support";

const slot = (from: string, minutes = 30) => ({
  start: at(`${from}Z`),
  end: at(`${from}Z`) + minutes * MINUTE,
});

const rank = ({
  busy = [],
  limit = 3,
  slots,
  theirTimeZone,
}: {
  busy?: Busy[];
  limit?: number;
  slots: ReturnType<typeof slot>[];
  theirTimeZone?: string;
}) =>
  rankSlots({ busy, limit, rules: RULES, slots, theirTimeZone }).map((picked) =>
    stamp(picked.start)
  );

describe("rankSlots", () => {
  test("spreads picks over different days", () => {
    expect(
      rank({
        slots: [
          slot("2026-11-02T09:00"),
          slot("2026-11-02T10:00"),
          slot("2026-11-03T09:00"),
          slot("2026-11-04T09:00"),
          slot("2026-11-05T09:00"),
        ],
      })
    ).toEqual(["2026-11-02T09:00", "2026-11-03T09:00", "2026-11-04T09:00"]);
  });

  test("falls back to more slots on the same day without overlapping picks", () => {
    expect(
      rank({
        slots: [
          slot("2026-11-02T09:00"),
          slot("2026-11-02T09:15"),
          slot("2026-11-02T10:00"),
        ],
      })
    ).toEqual(["2026-11-02T09:00", "2026-11-02T10:00"]);
  });

  test("prefers slots next to existing meetings", () => {
    expect(
      rank({
        busy: [
          {
            interval: span("2026-11-02T14:00Z", "2026-11-02T15:00Z"),
            weight: "hard",
          },
        ],
        limit: 1,
        slots: [
          slot("2026-11-02T09:00", 60),
          slot("2026-11-02T13:00", 60),
          slot("2026-11-02T15:00", 60),
        ],
      })
    ).toEqual(["2026-11-02T13:00"]);
  });

  test("prefers hours inside the other side's working day", () => {
    expect(
      rank({
        limit: 1,
        slots: [slot("2026-11-02T09:00", 60), slot("2026-11-02T14:00", 60)],
        theirTimeZone: "America/New_York",
      })
    ).toEqual(["2026-11-02T14:00"]);
  });

  test("avoids the last hour before a weekend", () => {
    const meetingBefore = (day: string): Busy => ({
      interval: span(`${day}T15:30Z`, `${day}T16:00Z`),
      weight: "hard",
    });
    expect(
      rank({
        busy: [meetingBefore("2026-11-05"), meetingBefore("2026-11-06")],
        limit: 2,
        slots: [
          slot("2026-11-05T10:00"),
          slot("2026-11-05T16:00"),
          slot("2026-11-06T13:00"),
          slot("2026-11-06T16:00"),
        ],
      })
    ).toEqual(["2026-11-05T16:00", "2026-11-06T13:00"]);
  });
  test("only the last shift before a weekend counts as the last hour", () => {
    expect(
      rankSlots({
        busy: [
          {
            interval: span("2026-11-06T11:00Z", "2026-11-06T11:30Z"),
            weight: "hard",
          },
        ],
        limit: 1,
        rules: {
          ...RULES,
          workingHours: [
            { day: "friday", start: 540, end: 720 },
            { day: "friday", start: 780, end: 1020 },
          ],
        },
        slots: [slot("2026-11-06T09:00"), slot("2026-11-06T11:30")],
        theirTimeZone: undefined,
      }).map((picked) => stamp(picked.start))
    ).toEqual(["2026-11-06T11:30"]);
  });
});
