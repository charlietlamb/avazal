import type { ChainSummary } from "@/ledger/api/contract/chain";
import { SOURCE_KINDS, type SourceKind } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import { chainStateView } from "@/ledger/features/chains/chain-state-view";
import { chainStatusPhrase } from "@/ledger/features/chains/chain-status-phrase";
import { listStamp } from "@/ledger/features/timeline/timeline-time";

const sourceOf = (type: string | undefined) =>
  SOURCE_KINDS.find(
    (kind): kind is SourceKind => type?.startsWith(`${kind}.`) ?? false
  );

export function ChainRowStatus({ chain }: { readonly chain: ChainSummary }) {
  const { status } = chain;
  const { icon, label } = chainStateView(chain);
  const showState =
    chain.linearState !== undefined ||
    (chain.anchor?.startsWith("linear:") === true &&
      (chain.state === "in_review" ||
        chain.state === "shipped" ||
        chain.state === "deploy_failed"));
  const source = sourceOf(status?.type);
  return (
    <>
      <div className="flex w-44 shrink-0 items-center gap-2 max-sm:hidden">
        <StateIcon state={icon} />
        <span className="truncate text-ink-body text-label/4.5">
          {!showState && status ? chainStatusPhrase(status) : label}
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
