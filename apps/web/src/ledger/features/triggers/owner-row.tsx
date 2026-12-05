import type { PersonRef } from "@/ledger/api/contract/person";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SidebarProperty } from "@/ledger/features/triggers/sidebar-property";

export function OwnerRow({ owner }: { readonly owner: PersonRef }) {
  return (
    <SidebarProperty
      icon={<PersonAvatar person={owner} size={16} />}
      label="Owner"
    >
      {owner.name.split(" ")[0]}
    </SidebarProperty>
  );
}
