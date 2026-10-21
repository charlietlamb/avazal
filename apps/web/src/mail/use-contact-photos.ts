import { useQuery } from "@tanstack/react-query";
import { contactsListQuery } from "@/contacts/contacts-api";

export function useContactPhotos(): ReadonlyMap<string, string> {
  const contacts = useQuery(contactsListQuery).data ?? [];
  return new Map(
    contacts.flatMap((contact): [string, string][] =>
      contact.photoUrl ? [[contact.email.toLowerCase(), contact.photoUrl]] : []
    )
  );
}
