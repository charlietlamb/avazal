import type { ActorPerson } from "@/ledger/api/contract/person";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

export function LogActorAvatar({ person }: { readonly person?: ActorPerson }) {
  return person ? (
    <PersonAvatar person={person} size={18} />
  ) : (
    <div className="size-4.5 shrink-0" />
  );
}
