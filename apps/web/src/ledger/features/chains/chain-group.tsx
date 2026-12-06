import type { ChainSummary } from "@/ledger/api/contract/chain";
import { ChainRow } from "@/ledger/features/chains/chain-row";

export function ChainGroup({
  title,
  chains,
}: {
  readonly title: string;
  readonly chains: readonly ChainSummary[];
}) {
  return (
    <section className="group/section flex flex-col">
      <h2 className="flex h-12 shrink-0 items-center gap-2 px-2 pt-3 font-medium text-ink-muted text-xs/4 group-first/section:h-9 group-first/section:pt-0">
        {title}
        <span className="text-ink-subtle tabular-nums">{chains.length}</span>
      </h2>
      {chains.map((chain) => (
        <ChainRow chain={chain} key={chain.id} />
      ))}
    </section>
  );
}
