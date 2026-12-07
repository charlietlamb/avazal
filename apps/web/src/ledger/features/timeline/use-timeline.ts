import type { Chain } from "@/ledger/api/contract/chain";
import { gatherChecks } from "@/ledger/features/timeline/check-list";
import {
  collapseRepeats,
  entryIndexOf,
  repeatKey,
} from "@/ledger/features/timeline/collapse-events";
import { withoutMergeCommits } from "@/ledger/features/timeline/pull-request-history";
import {
  eventCountOf,
  timelineWindow,
} from "@/ledger/features/timeline/timeline-window";
import { useEarlierEvents } from "@/ledger/features/timeline/use-earlier-events";
import { useExpandedRuns } from "@/ledger/features/timeline/use-expanded-runs";

export type TimelineChain = Pick<
  Chain,
  "id" | "items" | "leading" | "omitted" | "state"
>;

export function useTimeline(chain: TimelineChain) {
  const earlier = useEarlierEvents(chain);
  const head = chain.items.slice(0, chain.leading);
  const events = withoutMergeCommits([
    ...head,
    ...earlier.events,
    ...chain.items.slice(chain.leading),
  ]);
  const folded = collapseRepeats(gatherChecks(events), repeatKey);
  const lastLead = head.findLast((event) => events.includes(event));
  const window = timelineWindow(
    folded,
    Math.max(entryIndexOf(folded, lastLead?.id), 0) + 1
  );
  const { entries, expand } = useExpandedRuns(
    earlier.open ? folded : window.shown
  );
  return {
    chain,
    earlier,
    entries,
    events,
    expand,
    gap: Math.max(entryIndexOf(entries, lastLead?.id), 0),
    hidden: eventCountOf(window.hidden) + chain.omitted - earlier.events.length,
  };
}

export type TimelineModel = ReturnType<typeof useTimeline>;
