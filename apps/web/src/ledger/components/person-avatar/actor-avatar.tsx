import type { SourceKind } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

export function ActorAvatar({ kind }: { readonly kind: SourceKind }) {
  return (
    <span className="flex size-4.5 shrink-0 items-center justify-center rounded-[5px] shadow-line">
      <SourceIcon kind={kind} size={11} />
    </span>
  );
}
