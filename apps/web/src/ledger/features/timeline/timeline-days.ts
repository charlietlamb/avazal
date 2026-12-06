import type { TimelineEntry } from "@/ledger/features/timeline/collapse-events";
import { relativeDayLabel } from "@/ledger/lib/format-time";

export interface TimelineDay {
  readonly entries: readonly TimelineEntry[];
  readonly label: string;
}

const occurredAt = (entry: TimelineEntry) =>
  entry.kind === "event" ? entry.event.occurredAt : entry.events[0]?.occurredAt;

export const timelineDays = (
  entries: readonly TimelineEntry[]
): TimelineDay[] =>
  [
    ...Map.groupBy(entries, (entry) =>
      relativeDayLabel(occurredAt(entry) ?? "")
    ),
  ].map(([label, group]) => ({ label, entries: group }));
