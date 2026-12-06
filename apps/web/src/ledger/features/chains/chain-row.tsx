import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ChainSummary } from "@/ledger/api/contract/chain";
import { PersonStack } from "@/ledger/components/person-avatar/person-stack";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { anchorKind } from "@/ledger/features/chains/chain-anchor";
import { chainPeopleLabel } from "@/ledger/features/chains/chain-people-label";
import { ChainRowTrail } from "@/ledger/features/chains/chain-row-trail";
import { ChainStateDot } from "@/ledger/features/chains/chain-state-dot";
import { isEnded, STATE_LABEL } from "@/ledger/features/chains/chain-states";
import { listStamp } from "@/ledger/features/chains/chain-time";

export function ChainRow({ chain }: { readonly chain: ChainSummary }) {
  return (
    <Link
      className="flex shrink-0 items-center gap-4 rounded-lg p-3 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
      params={{ chainId: chain.id }}
      to="/chains/$chainId"
    >
      <div className="flex min-w-0 grow basis-0 flex-col gap-1.5">
        <TruncatedText
          className={cn(
            "font-medium text-title/5",
            isEnded(chain.state) ? "text-ink-muted" : "text-ink"
          )}
        >
          {chain.title}
        </TruncatedText>
        <div className="flex h-5 min-w-0 items-center gap-3">
          {chain.people.length > 0 ? (
            <div className="flex min-w-0 shrink-0 items-center gap-1.5">
              <PersonStack people={chain.people} />
              <span className="truncate text-ink-body text-label/4.5">
                {chainPeopleLabel(chain.people)}
              </span>
            </div>
          ) : null}
          <ChainRowTrail
            anchor={anchorKind(chain.key, chain.sources)}
            chainKey={chain.key}
            sources={chain.sources}
          />
        </div>
      </div>
      <div className="flex w-28 shrink-0 items-center gap-2 max-sm:hidden">
        <ChainStateDot state={chain.state} />
        <div className="font-medium text-ink-body text-xs/4">
          {STATE_LABEL[chain.state]}
        </div>
      </div>
      <div className="w-12 shrink-0 text-right font-mono text-ink-faint text-xs/4">
        {listStamp(chain.lastEventAt)}
      </div>
    </Link>
  );
}
