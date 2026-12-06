import type { ChainSummary } from "@/ledger/api/contract/chain";
import { SOURCE_KINDS, type SourceKind } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { ChainStateIcon } from "@/ledger/features/chains/chain-state-icon";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";
import { chainStatusPhrase } from "@/ledger/features/chains/chain-status-phrase";
import { listStamp } from "@/ledger/features/timeline/timeline-time";

const sourceOf = (type: string | undefined) =>
  SOURCE_KINDS.find(
    (kind): kind is SourceKind => type?.startsWith(`${kind}.`) ?? false
  );

export function ChainRowStatus({ chain }: { readonly chain: ChainSummary }) {
  const { status } = chain;
  const source = sourceOf(status?.type);
  return (
    <>
      <div className="flex w-44 shrink-0 items-center gap-2 max-sm:hidden">
        <ChainStateIcon state={chain.state} />
        <span className="truncate text-ink-body text-label/4.5">
          {status ? chainStatusPhrase(status) : STATE_LABEL[chain.state]}
        </span>
      </div>
      <div className="flex w-14 shrink-0 items-center justify-end gap-1.5">
        {source ? <SourceIcon kind={source} size={12} /> : null}
        <span className="text-ink-faint text-xs/4 tabular-nums">
          {listStamp(status?.at ?? chain.lastEventAt)}
        </span>
      </div>
    </>
  );
}
