import { Link } from "@tanstack/react-router";
import type { ChainSummary } from "@/ledger/api/contract/chain";
import { PersonStack } from "@/ledger/components/person-avatar/person-stack";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { ChainRowSources } from "@/ledger/features/chains/chain-row-sources";
import { ChainStateDot } from "@/ledger/features/chains/chain-state-dot";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";
import { listStamp } from "@/ledger/features/chains/chain-time";

export function ChainRow({ chain }: { readonly chain: ChainSummary }) {
  return (
    <Link
      className="flex h-11 shrink-0 items-center rounded-[7px] px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
      params={{ chainId: chain.id }}
      to="/chains/$chainId"
    >
      <TruncatedText className="w-18 shrink-0 pr-2 font-medium text-ink-muted text-xs/4">
        {chain.key}
      </TruncatedText>
      <TruncatedText className="w-75 shrink pr-2 font-medium text-ink text-label/4.5 max-lg:grow">
        {chain.title}
      </TruncatedText>
      <ChainRowSources sources={chain.sources} />
      <div className="flex w-32.5 shrink-0 items-center gap-2 max-sm:hidden">
        <ChainStateDot state={chain.state} />
        <div className="font-medium text-ink-body text-xs/4">
          {STATE_LABEL[chain.state]}
        </div>
      </div>
      <div className="flex w-21 shrink-0 items-center max-md:hidden">
        <PersonStack
          className="*:text-[9px] *:shadow-[0_0_0_1.5px_var(--color-panel)]"
          people={chain.people}
        />
      </div>
      <div className="w-14 shrink-0 text-right font-mono text-ink-faint text-xs/4">
        {listStamp(chain.lastEventAt)}
      </div>
    </Link>
  );
}
