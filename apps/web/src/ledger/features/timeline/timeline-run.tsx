import { cn } from "@avazal/ui/lib/utils";
import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { useEventRow } from "@/ledger/features/event/use-event-row";
import { useExpandRun } from "@/ledger/features/event/use-expand-run";
import { runFace } from "@/ledger/features/timeline/check-outcome";
import { RunBadge } from "@/ledger/features/timeline/run-badge";
import {
  TIMELINE_ROW,
  TimelineStep,
} from "@/ledger/features/timeline/timeline-step";
import { TimelineSummary } from "@/ledger/features/timeline/timeline-summary";

export function TimelineRun({
  run,
  events,
  first,
  last,
  terminal,
  onExpand,
}: {
  readonly run: readonly [EventView, ...EventView[]];
  readonly events: readonly EventView[];
  readonly first: boolean;
  readonly last: boolean;
  readonly terminal?: ChainState;
  readonly onExpand: () => void;
}) {
  const latest = run.at(-1) ?? run[0];
  const row = useEventRow(run.map(({ id }) => id));
  const expand = useExpandRun(latest, onExpand);
  return (
    <TimelineStep event={latest} first={first} last={last} terminal={terminal}>
      <button
        aria-expanded={false}
        className={cn(TIMELINE_ROW, row.className)}
        onClick={expand}
        ref={row.ref}
        type="button"
      >
        <TimelineSummary event={runFace(latest, run)} events={events} />
        <RunBadge run={run} />
      </button>
    </TimelineStep>
  );
}
