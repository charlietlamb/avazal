import { describe, expect, test } from "bun:test";
import { groupByDay } from "@/chat/chat-time";

const ZONE = "Europe/London";
const NOW = new Date("2026-10-21T09:15:00Z");

const labels = (dates: readonly string[]) =>
  groupByDay(
    dates.map((date) => new Date(date)),
    (at) => at,
    NOW,
    ZONE
  ).map((day) => day.label);

describe("groupByDay", () => {
  test("labels today, yesterday, then the weekday within the week", () => {
    expect(
      labels([
        "2026-10-21T08:00:00Z",
        "2026-10-20T15:00:00Z",
        "2026-10-19T10:00:00Z",
        "2026-10-16T10:00:00Z",
      ])
    ).toEqual(["Today", "Yesterday", "Monday", "Friday"]);
  });

  test("falls back to the full date after a week", () => {
    expect(labels(["2026-10-12T10:00:00Z"])).toEqual(["Monday 12th October"]);
  });

  test("groups consecutive items on the same day", () => {
    const days = groupByDay(
      [new Date("2026-10-21T08:00:00Z"), new Date("2026-10-21T07:00:00Z")],
      (at) => at,
      NOW,
      ZONE
    );
    expect(days.map((day) => day.items.length)).toEqual([2]);
  });
});
