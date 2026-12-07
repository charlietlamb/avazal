import { useState } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import type { TimelineEntry } from "@/ledger/features/timeline/collapse-events";

export function useExpandedRuns(collapsed: readonly TimelineEntry[]): {
  readonly entries: readonly TimelineEntry[];
  readonly expand: (run: readonly EventView[]) => void;
} {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  return {
    entries: collapsed.flatMap((entry): TimelineEntry[] =>
      entry.kind === "run" && entry.events.some(({ id }) => expanded.has(id))
        ? entry.events.map((event) => ({ kind: "event", event }))
        : [entry]
    ),
    expand: (run) =>
      setExpanded((open) => new Set([...open, ...run.map(({ id }) => id)])),
  };
}
