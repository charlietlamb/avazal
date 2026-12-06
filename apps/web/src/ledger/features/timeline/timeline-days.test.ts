import { expect, setSystemTime, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { timelineDays } from "@/ledger/features/timeline/timeline-days";

setSystemTime(new Date("2026-12-03T12:00:00Z"));

const at = (seq: number, occurredAt: string) =>
  ({ id: `evt_${seq}`, seq, occurredAt }) as EventView;

const shape = (days: ReturnType<typeof timelineDays>) =>
  days.map(({ label, entries }) => [
    label,
    entries.map((entry) =>
      entry.kind === "event"
        ? entry.event.seq
        : entry.events.map((event) => event.seq)
    ),
  ]);

test("a run that spans days splits under each day", () => {
  const run = [
    at(2, "2026-12-02T09:00:00Z"),
    at(3, "2026-12-02T10:00:00Z"),
    at(4, "2026-12-03T08:00:00Z"),
  ];
  expect(
    shape(
      timelineDays([
        { kind: "event", event: at(1, "2026-12-02T08:00:00Z") },
        { kind: "run", events: run },
        { kind: "event", event: at(5, "2026-12-03T10:00:00Z") },
      ])
    )
  ).toEqual([
    ["Yesterday", [1, [2, 3]]],
    ["Today", [4, 5]],
  ]);
});

test("days this week read as weekdays, older days as dates", () => {
  expect(
    shape(
      timelineDays([
        { kind: "event", event: at(1, "2026-11-20T08:00:00Z") },
        { kind: "event", event: at(2, "2026-11-30T08:00:00Z") },
      ])
    )
  ).toEqual([
    ["Fri, 20 Nov", [1]],
    ["Monday", [2]],
  ]);
});

test("no entries have no days", () => {
  expect(timelineDays([])).toEqual([]);
});
