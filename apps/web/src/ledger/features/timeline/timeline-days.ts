import type { EventView } from "@/ledger/api/contract/event";
import {
  hiddenEntries,
  type TimelineEntry,
} from "@/ledger/features/timeline/collapse-events";
import { relativeDayLabel } from "@/ledger/lib/format-time";

export interface TimelineDay {
  readonly entries: readonly TimelineEntry[];
  readonly label: string;
}

const dayOf = (event: EventView) => relativeDayLabel(event.occurredAt);

const byDay = (entry: TimelineEntry): [string, TimelineEntry][] =>
  entry.kind === "event"
    ? [[dayOf(entry.event), entry]]
    : [...Map.groupBy(entry.events, dayOf)].flatMap(([label, events]) =>
        hiddenEntries(events).map((part): [string, TimelineEntry] => [
          label,
          part,
        ])
      );

export const timelineDays = (
  entries: readonly TimelineEntry[]
): TimelineDay[] =>
  [...Map.groupBy(entries.flatMap(byDay), ([label]) => label)].map(
    ([label, group]) => ({
      label,
      entries: group.map(([, entry]) => entry),
    })
  );
