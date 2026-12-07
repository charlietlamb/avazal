import type { Chain } from "@/ledger/api/contract/chain";
import { gatherChecks } from "@/ledger/features/timeline/check-list";
import {
  collapseRepeats,
  entryIndexOf,
  repeatKey,
} from "@/ledger/features/timeline/collapse-events";
import { withoutMergeCommits } from "@/ledger/features/timeline/pull-request-history";
import { useEarlierEvents } from "@/ledger/features/timeline/use-earlier-events";
import { useExpandedRuns } from "@/ledger/features/timeline/use-expanded-runs";

export type TimelineChain = Pick<
  Chain,
  "id" | "items" | "leading" | "omitted" | "state"
>;

export function useTimeline(chain: TimelineChain) {
  const earlier = useEarlierEvents(chain);
  const head = chain.items.slice(0, chain.leading);
  const shown = withoutMergeCommits([
    ...head,
    ...earlier.events,
    ...chain.items.slice(chain.leading),
  ]);
  const { entries, expand } = useExpandedRuns(
    collapseRepeats(gatherChecks(shown), repeatKey)
  );
  const lastLead = head.findLast((event) => shown.includes(event));
  const gap = Math.max(entryIndexOf(entries, lastLead?.id), 0);
  return { chain, earlier, entries, expand, gap, shown };
}

export type TimelineModel = ReturnType<typeof useTimeline>;
