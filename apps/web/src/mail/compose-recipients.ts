import type { Contact, Thread } from "@avazal/schema/mail";
import { isSelf } from "@/mail/thread";

const sameEmail = (left: Contact, right: Contact) =>
  left.email.toLowerCase() === right.email.toLowerCase();

export const knownContacts = (
  threads: readonly Thread[],
  self: Contact
): readonly Contact[] => {
  const contacts = threads
    .flatMap((thread) => thread.participants)
    .filter((contact) => !isSelf(self, contact));
  return contacts.filter(
    (contact, index) =>
      contacts.findIndex((other) => sameEmail(other, contact)) === index
  );
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const byName = (known: readonly Contact[], query: string) => {
  const name = query.toLowerCase();
  const exact = known.find((contact) => contact.name.toLowerCase() === name);
  if (exact) {
    return exact;
  }
  const prefixed = known.filter((contact) =>
    contact.name
      .toLowerCase()
      .split(" ")
      .some((part) => part.startsWith(name))
  );
  return prefixed.length === 1 ? prefixed[0] : null;
};

export const resolveRecipient = (
  text: string,
  known: readonly Contact[]
): Contact | null => {
  const query = text.trim();
  if (EMAIL.test(query)) {
    const email = { name: query, email: query };
    return known.find((contact) => sameEmail(contact, email)) ?? email;
  }
  return query ? byName(known, query) : null;
};

export const withRecipient = (
  recipients: readonly Contact[],
  contact: Contact
): readonly Contact[] =>
  recipients.some((recipient) => sameEmail(recipient, contact))
    ? recipients
    : [...recipients, contact];
