import type { Chain } from "@/ledger/api/contract/chain";
import {
  collapseRepeats,
  entryIndexOf,
  entryKey,
  repeatKey,
} from "@/ledger/features/timeline/collapse-events";
import { withoutMergeCommits } from "@/ledger/features/timeline/pull-request-history";
import { TimelineEntryLine } from "@/ledger/features/timeline/timeline-entry-line";
import { TimelineOmitted } from "@/ledger/features/timeline/timeline-omitted";
import { useEarlierEvents } from "@/ledger/features/timeline/use-earlier-events";
import { useExpandedRuns } from "@/ledger/features/timeline/use-expanded-runs";

export function Timeline({
  chain,
}: {
  readonly chain: Pick<Chain, "id" | "items" | "leading" | "omitted" | "state">;
}) {
  const earlier = useEarlierEvents(chain);
  const head = chain.items.slice(0, chain.leading);
  const shown = withoutMergeCommits([
    ...head,
    ...earlier.events,
    ...chain.items.slice(chain.leading),
  ]);
  const { entries, expand } = useExpandedRuns(
    collapseRepeats(shown, repeatKey)
  );
  const end = entries.length - 1;
  const lastLead = head.findLast((event) => shown.includes(event));
  const gap = Math.max(entryIndexOf(entries, lastLead?.id), 0);
  return (
    <ol className="mt-4.5 flex flex-col">
      {entries.map((entry, index) => {
        const line = (
          <TimelineEntryLine
            entry={entry}
            events={shown}
            first={index === 0}
            key={entryKey(entry)}
            last={index === end}
            onExpand={expand}
            terminal={index === end ? chain.state : undefined}
          />
        );
        return index === gap && chain.omitted > 0
          ? [
              line,
              <TimelineOmitted
                count={chain.omitted}
                key="omitted"
                loading={earlier.loading}
                onIntent={earlier.prefetch}
                onToggle={earlier.toggle}
                open={earlier.open}
              />,
            ]
          : line;
      })}
    </ol>
  );
}
