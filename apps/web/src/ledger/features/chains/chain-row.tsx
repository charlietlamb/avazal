import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ChainSummary } from "@/ledger/api/contract/chain";
import { PersonStack } from "@/ledger/components/person-avatar/person-stack";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { anchorKind } from "@/ledger/features/chains/chain-anchor";
import { ChainRowSources } from "@/ledger/features/chains/chain-row-sources";
import { ChainStateDot } from "@/ledger/features/chains/chain-state-dot";
import { isEnded, STATE_LABEL } from "@/ledger/features/chains/chain-states";
import { listStamp } from "@/ledger/features/chains/chain-time";

export function ChainRow({ chain }: { readonly chain: ChainSummary }) {
  const anchor = anchorKind(chain.key, chain.sources);
  return (
    <Link
      className="flex h-11 shrink-0 items-center rounded-[7px] px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
      params={{ chainId: chain.id }}
      to="/chains/$chainId"
    >
      <div className="flex w-5.5 shrink-0 items-center max-sm:hidden">
        {anchor ? <SourceIcon kind={anchor} size={14} /> : null}
      </div>
      <TruncatedText className="w-26 shrink-0 pr-2 font-medium text-ink-muted text-xs/4 tabular-nums max-sm:w-22">
        {chain.key}
      </TruncatedText>
      <TruncatedText
        className={cn(
          "grow basis-0 pr-4 font-medium text-label/4.5",
          isEnded(chain.state) ? "text-ink-muted" : "text-ink"
        )}
      >
        {chain.title}
      </TruncatedText>
      <ChainRowSources sources={chain.sources} />
      <div className="flex w-28 shrink-0 items-center gap-2 max-sm:hidden">
        <ChainStateDot state={chain.state} />
        <div className="font-medium text-ink-body text-xs/4">
          {STATE_LABEL[chain.state]}
        </div>
      </div>
      <div className="flex w-16 shrink-0 items-center max-md:hidden">
        <PersonStack
          className="*:text-[9px] *:shadow-[0_0_0_1.5px_var(--color-panel)]"
          people={chain.people}
        />
      </div>
      <div className="w-12 shrink-0 text-right font-mono text-ink-faint text-xs/4">
        {listStamp(chain.lastEventAt)}
      </div>
    </Link>
  );
}
