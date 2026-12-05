import type { PersonRef } from "@/ledger/api/contract/person";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { PropertyRow } from "@/ledger/features/triggers/property-row";

export function OwnerRow({ owner }: { readonly owner: PersonRef }) {
  return (
    <PropertyRow label="Owner">
      <PersonAvatar person={owner} size={18} />
      {owner.name.split(" ")[0]}
    </PropertyRow>
  );
}
