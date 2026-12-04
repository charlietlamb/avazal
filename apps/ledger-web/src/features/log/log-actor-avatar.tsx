import type { PersonRef } from "@/api/contract/person";
import { PersonAvatar } from "@/components/person-avatar/person-avatar";

export function LogActorAvatar({ person }: { readonly person?: PersonRef }) {
  return person ? (
    <PersonAvatar person={person} size={18} />
  ) : (
    <div className="size-4.5 shrink-0" />
  );
}
