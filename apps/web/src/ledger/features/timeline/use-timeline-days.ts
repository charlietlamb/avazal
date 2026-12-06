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

export const runKey = (events: readonly EventView[]) => events[0]?.id ?? "";

export function useTimelineDays(
  events: readonly EventView[],
  options: CollapseOptions
): {
  readonly days: readonly TimelineDay[];
  readonly expand: (key: string) => void;
} {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const entries = collapseEvents(events, options).flatMap(
    (entry): TimelineEntry[] =>
      entry.kind === "run" && expanded.has(runKey(entry.events))
        ? entry.events.map((event) => ({ kind: "event", event }))
        : [entry]
  );
  return {
    days: timelineDays(entries),
    expand: (key) => setExpanded((open) => new Set(open).add(key)),
  };
}
