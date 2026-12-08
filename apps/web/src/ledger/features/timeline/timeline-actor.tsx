import type { ActorPerson } from "@/ledger/api/contract/person";
import type { SourceKind } from "@/ledger/api/contract/source";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

export function TimelineActor({
  kind,
  person,
}: {
  readonly kind: SourceKind | undefined;
  readonly person?: ActorPerson | undefined;
}) {
  return (
    <>
      {kind ? (
        <SourceIcon kind={kind} size={14} />
      ) : (
        <span className="size-3.5 shrink-0" />
      )}
      {person ? (
        <PersonAvatar className="ml-0.75" person={person} size={18} />
      ) : (
        <span className="ml-0.75 size-4.5 shrink-0" />
      )}
    </>
  );
}
