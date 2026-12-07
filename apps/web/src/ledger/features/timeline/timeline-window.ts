import type { TimelineEntry } from "@/ledger/features/timeline/collapse-events";

const RECENT_ENTRIES = 5;
const FEWEST_SAVED_ROWS = 3;

export const eventCountOf = (entries: readonly TimelineEntry[]) =>
  entries.reduce(
    (count, entry) =>
      count + (entry.kind === "event" ? 1 : entry.events.length),
    0
  );

export const timelineWindow = (
  entries: readonly TimelineEntry[],
  lead: number
) => {
  const tail = Math.max(lead, entries.length - RECENT_ENTRIES);
  const hidden = entries.slice(lead, tail);
  return hidden.length - 1 < FEWEST_SAVED_ROWS
    ? { hidden: [], shown: entries }
    : { hidden, shown: [...entries.slice(0, lead), ...entries.slice(tail)] };
};
