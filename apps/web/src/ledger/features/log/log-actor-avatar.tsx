import type { ActorPerson } from "@/ledger/api/contract/person";
import type { SourceKind } from "@/ledger/api/contract/source";
import { ActorAvatar } from "@/ledger/components/person-avatar/actor-avatar";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";

export function LogActorAvatar({
  kind,
  person,
}: {
  readonly kind: SourceKind;
  readonly person: ActorPerson | undefined;
}) {
  if (!person) {
    return <ActorAvatar kind={kind} />;
  }

  const label = `Source: ${SOURCE_KIND_LABEL[kind]}`;
  return (
    <span className="relative block size-4.5 shrink-0" title={label}>
      <PersonAvatar person={person} size={18} />
      <span className="pointer-events-none absolute right-0 bottom-0 grid size-2.5 place-items-center rounded-xs bg-panel text-ink shadow-line">
        <SourceIcon kind={kind} size={8} />
        <span className="sr-only">{label}</span>
      </span>
    </span>
  );
}
