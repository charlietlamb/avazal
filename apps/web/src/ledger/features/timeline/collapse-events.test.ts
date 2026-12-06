import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import {
  type CollapseOptions,
  collapseEvents,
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
    "keeps everything when nothing is old",
    { keepFirst: 1, keepAfterSeq: 0 },
    [1, 2, 3, 4, 5, 6, 7, 8],
  ],
  [
    "folds the middle between the first and the new",
    { keepFirst: 1, keepAfterSeq: 6 },
    [1, [2, 3, 4, 5, 6], 7, 8],
  ],
  [
    "keeps a single hidden event as a line",
    { keepFirst: 2, keepAfterSeq: 3 },
    [1, 2, 3, 4, 5, 6, 7, 8],
  ],
  [
    "folds everything after the first when nothing is new",
    { keepFirst: 1, keepAfterSeq: 8 },
    [1, [2, 3, 4, 5, 6, 7, 8]],
  ],
  [
    "folds from the start with no kept head",
    { keepFirst: 0, keepAfterSeq: 5 },
    [[1, 2, 3, 4, 5], 6, 7, 8],
  ],
  [
    "keeps all events inside the head",
    { keepFirst: 8, keepAfterSeq: 8 },
    [1, 2, 3, 4, 5, 6, 7, 8],
  ],
];

for (const [name, options, expected] of cases) {
  test(name, () => {
    expect(shape(collapseEvents(events, options))).toEqual(expected);
  });
}

test("an empty timeline has no entries", () => {
  expect(collapseEvents([], { keepFirst: 1, keepAfterSeq: 0 })).toEqual([]);
});
