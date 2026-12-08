import type { SourceKind } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

export function ActorAvatar({
  kind,
}: {
  readonly kind: SourceKind | undefined;
}) {
  return (
    <span className="flex size-4.5 shrink-0 items-center justify-center rounded-[5px] shadow-line">
      {kind ? <SourceIcon kind={kind} size={11} /> : null}
    </span>
  );
}
