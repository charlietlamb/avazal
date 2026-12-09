import { useSuspenseQuery } from "@tanstack/react-query";
import { EventChainLink } from "@/ledger/features/event/event-chain-link";
import { EventChainRun } from "@/ledger/features/event/event-chain-run";
import { EventChainStep } from "@/ledger/features/event/event-chain-step";
import {
  collapseRepeats,
  entryKey,
  keepVisible,
  phraseKey,
} from "@/ledger/features/timeline/collapse-events";
import { useExpandedRuns } from "@/ledger/features/timeline/use-expanded-runs";
import { chainPreviewOptions } from "@/ledger/queries/chain-queries";

export function EventChainList({
  chainId,
  eventId,
}: {
  readonly chainId: string;
  readonly eventId: string;
}) {
  const { data: chain } = useSuspenseQuery(chainPreviewOptions(chainId));
  const { entries, expand } = useExpandedRuns(
    keepVisible(collapseRepeats(chain.items, phraseKey), eventId)
  );
  return (
    <section
      aria-label="Chain"
      className="flex flex-col rounded-[10px] bg-fill-card p-1 shadow-[inset_0_0_0_0.5px_var(--color-border)]"
    >
      <EventChainLink chain={chain} />
      <div className="mx-1 h-px bg-border-subtle" />
      <ol className="relative flex flex-col pt-1">
        <div className="absolute top-5 bottom-4 left-2.5 w-px bg-line-strong" />
        {entries.map((entry) => (
          <li className="relative" key={entryKey(entry)}>
            {entry.kind === "event" ? (
              <EventChainStep
                current={entry.event.id === eventId}
                event={entry.event}
                events={chain.items}
              />
            ) : (
              <EventChainRun
                events={chain.items}
                onExpand={() => expand(entry.events)}
                run={entry.events}
              />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
