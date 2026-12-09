import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { isCheck } from "@/ledger/features/timeline/check-outcome";
import type { TimelineEntry } from "@/ledger/features/timeline/collapse-events";
import { TimelineChecks } from "@/ledger/features/timeline/timeline-checks";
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
  const [first, ...rest] =
    entry.kind === "event" ? [entry.event] : entry.events;
  if (!first) {
    return null;
  }
  if (isCheck(first)) {
    return <TimelineChecks events={events} run={[first, ...rest]} {...place} />;
  }
  if (entry.kind === "event") {
    return <TimelineLine event={first} events={events} {...place} />;
  }
  return (
    <TimelineRun
      events={events}
      onExpand={() => onExpand(entry.events)}
      run={[first, ...rest]}
      {...place}
    />
  );
}
