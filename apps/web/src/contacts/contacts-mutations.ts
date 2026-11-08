import type { ContactId, ContactPatch } from "@avazal/schema/contacts/contacts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateContact } from "@/contacts/contacts-api";
import { CONTACTS_KEY } from "@/contacts/contacts-queries";

export function useUpdateContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      contactId,
      patch,
    }: {
      readonly contactId: ContactId;
      readonly patch: ContactPatch;
    }) => updateContact(contactId, patch),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CONTACTS_KEY }),
  });
}
