import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import type { ChainSummary } from "@/ledger/api/contract/chain";
import { SOURCE_KINDS, type SourceKind } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";
import { chainStatusPhrase } from "@/ledger/features/chains/chain-status-phrase";
import { type ChainTone, toneOf } from "@/ledger/features/chains/chain-tone";
import { listStamp } from "@/ledger/features/timeline/timeline-time";

const TONE_ICON = {
  blocked: "blocked",
  moving: "doing",
  waiting: "todo",
  done: "done",
  stopped: "canceled",
} as const satisfies Record<ChainTone, string>;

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
        <TodoStatusIcon status={TONE_ICON[toneOf(chain.state)]} />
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
