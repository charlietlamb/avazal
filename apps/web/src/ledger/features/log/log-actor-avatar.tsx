import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import type { ActorPerson } from "@/ledger/features/log/event-person";

export function LogActorAvatar({ person }: { readonly person?: ActorPerson }) {
  return person ? (
    <PersonAvatar person={person} size={18} />
  ) : (
    <div className="size-4.5 shrink-0" />
  );
}
