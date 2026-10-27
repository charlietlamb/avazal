import { describe, expect, test } from "bun:test";
import {
  activityTime,
  groupByDay,
  replyStamp,
  stampTime,
} from "@/chat/chat-time";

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

describe("chat stamps", () => {
  const spread = [
    "2026-10-21T08:58:00Z",
    "2026-10-20T15:12:00Z",
    "2026-10-13T09:20:00Z",
    "2025-12-12T09:15:00Z",
  ].map((iso) => new Date(iso));

  test("stampTime shows the clock today and the day before it otherwise", () => {
    expect(spread.map((at) => stampTime(at, NOW, ZONE))).toEqual([
      "9:58 AM",
      "Yesterday 4:12 PM",
      "Tuesday 13th October 10:20 AM",
      "Friday 12th December 2025 9:15 AM",
    ]);
  });

  test("replyStamp reads today at, or the day at", () => {
    expect(spread.map((at) => replyStamp(at, NOW, ZONE))).toEqual([
      "today at 9:58 AM",
      "Yesterday at 4:12 PM",
      "Tuesday 13th October at 10:20 AM",
      "Friday 12th December 2025 at 9:15 AM",
    ]);
  });

  test("activityTime shows the clock today and the weekday otherwise", () => {
    expect(spread.map((at) => activityTime(at, NOW, ZONE))).toEqual([
      "9:58 AM",
      "Tue",
      "Tue",
      "Fri",
    ]);
  });
});
