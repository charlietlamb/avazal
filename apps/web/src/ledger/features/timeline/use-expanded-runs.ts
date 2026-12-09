import type { EventView } from "@/ledger/api/contract/event";
import type { TimelineEntry } from "@/ledger/features/timeline/collapse-events";
import { useOpenRuns } from "@/ledger/features/timeline/use-open-runs";

export function useExpandedRuns(collapsed: readonly TimelineEntry[]): {
  readonly entries: readonly TimelineEntry[];
  readonly expand: (run: readonly EventView[]) => void;
} {
  const { isOpen, toggle } = useOpenRuns();
  return {
    entries: collapsed.flatMap((entry): TimelineEntry[] =>
      entry.kind === "run" && isOpen(entry.events)
        ? entry.events.map((event) => ({ kind: "event", event }))
        : [entry]
    ),
    expand: toggle,
  };
}
