import { useQuery } from "@tanstack/react-query";
import { contactsListQuery } from "@/contacts/contacts-api";

export function useContactPhoto(email: string): string | null {
  const address = email.toLowerCase();
  return (
    useQuery({
      ...contactsListQuery,
      select: (contacts) =>
        contacts.find((contact) => contact.email.toLowerCase() === address)
          ?.photoUrl ?? null,
    }).data ?? null
  );
}
