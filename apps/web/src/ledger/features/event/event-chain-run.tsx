import type { EventView } from "@/ledger/api/contract/event";
import {
  CHAIN_STEP_ROW,
  EventChainLine,
} from "@/ledger/features/event/event-chain-line";
import { useExpandRun } from "@/ledger/features/event/use-expand-run";
import { runFace } from "@/ledger/features/timeline/check-outcome";
import { RunBadge } from "@/ledger/features/timeline/run-badge";

export function EventChainRun({
  run,
  events,
  onExpand,
}: {
  readonly run: readonly EventView[];
  readonly events: readonly EventView[];
  readonly onExpand: () => void;
}) {
  const latest = run.at(-1);
  const expand = useExpandRun(latest, onExpand);
  return latest ? (
    <button
      aria-expanded={false}
      className={CHAIN_STEP_ROW}
      onClick={expand}
      type="button"
    >
      <EventChainLine event={runFace(latest, run)} events={events}>
        <RunBadge run={run} />
      </EventChainLine>
    </button>
  ) : null;
}
