import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { EventRowButton } from "@/ledger/features/event/event-row-button";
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
  const expand = useExpandRun(latest, onExpand);
  return (
    <TimelineStep event={latest} first={first} last={last} terminal={terminal}>
      <EventRowButton
        aria-expanded={false}
        className={TIMELINE_ROW}
        ids={run.map(({ id }) => id)}
        onClick={expand}
      >
        <TimelineSummary event={runFace(latest, run)} events={events} />
        <RunBadge run={run} />
      </EventRowButton>
    </TimelineStep>
  );
}
