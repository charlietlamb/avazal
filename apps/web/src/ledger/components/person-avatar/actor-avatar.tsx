import type { ActorPerson } from "@/ledger/api/contract/person";
import type { SourceKind } from "@/ledger/api/contract/source";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

export function ActorAvatar({
  kind,
  person,
}: {
  readonly kind: SourceKind | undefined;
  readonly person?: ActorPerson | undefined;
}) {
  return person ? (
    <PersonAvatar person={person} size={18} />
  ) : (
    <span className="flex size-4.5 shrink-0 items-center justify-center rounded-[5px] shadow-[inset_0_0_0_1px_var(--color-border)]">
      {kind ? <SourceIcon kind={kind} size={11} /> : null}
    </span>
  );
}
