import type { ChainSummary } from "@/ledger/api/contract/chain";
import { GroupHeader } from "@/ledger/components/group-header/group-header";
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
      <GroupHeader
        className="h-12 pt-3 group-first/section:h-9 group-first/section:pt-0"
        count={chains.length}
        title={title}
      />
      {chains.map((chain) => (
        <ChainRow chain={chain} key={chain.id} />
      ))}
    </section>
  );
}
