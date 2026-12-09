import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import {
  type CollapseOptions,
  collapseEvents,
  collapseRepeats,
  keepVisible,
  type TimelineEntry,
} from "@/ledger/features/timeline/collapse-events";

const events = Array.from(
  { length: 8 },
  (_, index) => ({ id: `evt_${index + 1}`, seq: index + 1 }) as EventView
);

const shape = (entries: readonly TimelineEntry[]) =>
  entries.map((entry) =>
    entry.kind === "event"
      ? entry.event.seq
      : entry.events.map((event) => event.seq)
  );

const cases: readonly (readonly [
  string,
  CollapseOptions,
  ReturnType<typeof shape>,
])[] = [
  [
    "keeps everything when the head and tail cover it",
    { keepFirst: 4, keepLast: 4 },
    [1, 2, 3, 4, 5, 6, 7, 8],
  ],
  [
    "folds the middle between the head and the tail",
    { keepFirst: 2, keepLast: 3 },
    [1, 2, [3, 4, 5], 6, 7, 8],
  ],
  [
    "keeps a single hidden event as a line",
    { keepFirst: 2, keepLast: 5 },
    [1, 2, 3, 4, 5, 6, 7, 8],
  ],
  [
    "never folds the last event",
    { keepFirst: 1, keepLast: 0 },
    [1, [2, 3, 4, 5, 6, 7], 8],
  ],
  [
    "folds from the start with no kept head",
    { keepFirst: 0, keepLast: 3 },
    [[1, 2, 3, 4, 5], 6, 7, 8],
  ],
  [
    "keeps all events inside the head",
    { keepFirst: 8, keepLast: 8 },
    [1, 2, 3, 4, 5, 6, 7, 8],
  ],
];

for (const [name, options, expected] of cases) {
  test(name, () => {
    expect(shape(collapseEvents(events, options))).toEqual(expected);
  });
}

test("an empty timeline has no entries", () => {
  expect(collapseEvents([], { keepFirst: 1, keepLast: 1 })).toEqual([]);
});

test("folds consecutive repeats and keeps one-offs as lines", () => {
  const titles = ["a", "a", "a", "b", "a", "a", "c", "a"];
  const titled = events.map((event, index) => ({
    ...event,
    title: titles[index] ?? "",
  }));
  expect(shape(collapseRepeats(titled, (event) => event.title))).toEqual([
    [1, 2, 3],
    4,
    [5, 6],
    7,
    8,
  ]);
});

test("keeps the current event out of a folded run", () => {
  const run: TimelineEntry[] = [{ kind: "run", events }];
  expect(shape(keepVisible(run, "evt_6"))).toEqual([
    [1, 2, 3, 4, 5],
    6,
    [7, 8],
  ]);
  expect(shape(keepVisible(run, "evt_2"))).toEqual([1, 2, [3, 4, 5, 6, 7, 8]]);
  expect(shape(keepVisible(run, "evt_9"))).toEqual([[1, 2, 3, 4, 5, 6, 7, 8]]);
});
