import type { ContactSummary } from "@avazal/schema/contacts/contacts";
import { useQuery } from "@tanstack/react-query";
import { contactsListQuery } from "@/contacts/contacts-queries";

const NO_PHOTOS: ReadonlyMap<string, string> = new Map();

const photosByEmail = (
  contacts: readonly ContactSummary[]
): ReadonlyMap<string, string> =>
  new Map(
    contacts.flatMap((contact): [string, string][] =>
      contact.photoUrl ? [[contact.email.toLowerCase(), contact.photoUrl]] : []
    )
  );

export function useContactPhotos(): ReadonlyMap<string, string> {
  return (
    useQuery({ ...contactsListQuery, select: photosByEmail }).data ?? NO_PHOTOS
  );
}

export function useContactPhoto(email: string): string | null {
  return useContactPhotos().get(email.toLowerCase()) ?? null;
}
