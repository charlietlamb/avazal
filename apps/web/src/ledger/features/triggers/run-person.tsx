import type { PersonRef } from "@/ledger/api/contract/person";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

export function RunPerson({ person }: { readonly person: PersonRef }) {
  return (
    <span className="flex items-center gap-1.5">
      <PersonAvatar person={person} size={18} />
      <span className="whitespace-pre font-medium text-ink text-label/4.5">
        {person.name.split(" ")[0]}
      </span>
    </span>
  );
}
