import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type { TimelineEntry } from "@/ledger/features/timeline/collapse-events";
import { TimelineLine } from "@/ledger/features/timeline/timeline-line";
import { TimelineRun } from "@/ledger/features/timeline/timeline-run";

export function TimelineEntryLine({
  entry,
  events,
  onExpand,
  ...place
}: {
  readonly entry: TimelineEntry;
  readonly events: readonly EventView[];
  readonly onExpand: (run: readonly EventView[]) => void;
  readonly first: boolean;
  readonly last: boolean;
  readonly terminal?: ChainState;
}) {
  if (entry.kind === "event") {
    return <TimelineLine event={entry.event} events={events} {...place} />;
  }
  const [first, ...rest] = entry.events;
  return first ? (
    <TimelineRun
      events={events}
      onExpand={() => onExpand(entry.events)}
      run={[first, ...rest]}
      {...place}
    />
  ) : null;
}
