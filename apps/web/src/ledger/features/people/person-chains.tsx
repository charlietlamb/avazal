import { Link } from "@tanstack/react-router";
import type { EventChain, EventView } from "@/ledger/api/contract/event";
import { ASIDE_ROW } from "@/ledger/components/aside-section/aside-row";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { ChainStateIcon } from "@/ledger/features/chains/chain-state-icon";
import { isEnded } from "@/ledger/features/chains/chain-states";

const SHOWN = 5;

const openChains = (events: readonly EventView[]) => [
  ...new Map(
    events.flatMap(({ chain }) =>
      chain && !isEnded(chain.state) && chain.state !== "shipped"
        ? [[chain.key, chain] as const]
        : []
    )
  ).values(),
];

export function PersonChains({
  events,
}: {
  readonly events: readonly EventView[];
}) {
  const chains: readonly EventChain[] = openChains(events);
  if (chains.length === 0) {
    return null;
  }
  return (
    <AsideSection className="pt-5" count={chains.length} label="Open chains">
      {chains.slice(0, SHOWN).map((chain) => (
        <Link
          className={`${ASIDE_ROW} hover:bg-alpha-4 focus-visible:bg-alpha-4`}
          key={chain.key}
          params={{ chainId: chain.key }}
          to="/chains/$chainId"
        >
          <ChainStateIcon state={chain.state} />
          <TruncatedText className="grow basis-0 font-medium text-ink">
            {chain.title}
          </TruncatedText>
          <span className="max-w-28 shrink-0 truncate font-mono text-ink-faint text-xs/4">
            {chain.key}
          </span>
        </Link>
      ))}
    </AsideSection>
  );
}
