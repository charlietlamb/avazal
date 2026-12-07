import type { Chain } from "@/ledger/api/contract/chain";
import {
  collapseRepeats,
  repeatKey,
} from "@/ledger/features/timeline/collapse-events";
import { withoutMergeCommits } from "@/ledger/features/timeline/pull-request-history";
import { useEarlierEvents } from "@/ledger/features/timeline/use-earlier-events";
import { useExpandedRuns } from "@/ledger/features/timeline/use-expanded-runs";

export type TimelineChain = Pick<Chain, "id" | "items" | "omitted" | "state">;

export function useTimeline(chain: TimelineChain) {
  const earlier = useEarlierEvents(chain);
  const [head, ...tail] = chain.items;
  const shown = withoutMergeCommits(
    head ? [head, ...earlier.events, ...tail] : []
  );
  const { entries, expand } = useExpandedRuns(
    collapseRepeats(shown, repeatKey)
  );
  return { chain, earlier, entries, expand, shown };
}

export type TimelineModel = ReturnType<typeof useTimeline>;
