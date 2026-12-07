import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { RunCount } from "@/ledger/features/timeline/run-count";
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
  return (
    <TimelineStep event={latest} first={first} last={last} terminal={terminal}>
      <button
        aria-expanded={false}
        className={TIMELINE_ROW}
        onClick={onExpand}
        type="button"
      >
        <TimelineSummary event={latest} events={events} />
        <RunCount count={run.length} />
      </button>
    </TimelineStep>
  );
}
