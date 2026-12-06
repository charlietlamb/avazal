import { useState } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import {
  type CollapseOptions,
  collapseEvents,
  type TimelineEntry,
} from "@/ledger/features/timeline/collapse-events";
import {
  type TimelineDay,
  timelineDays,
} from "@/ledger/features/timeline/timeline-days";

export function useTimelineDays(
  events: readonly EventView[],
  options: CollapseOptions
): {
  readonly days: readonly TimelineDay[];
  readonly expand: (run: readonly EventView[]) => void;
} {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const entries = collapseEvents(events, options).flatMap(
    (entry): TimelineEntry[] =>
      entry.kind === "run" && entry.events.some(({ id }) => expanded.has(id))
        ? entry.events.map((event) => ({ kind: "event", event }))
        : [entry]
  );
  return {
    days: timelineDays(entries),
    expand: (run) =>
      setExpanded((open) => new Set([...open, ...run.map(({ id }) => id)])),
  };
}
