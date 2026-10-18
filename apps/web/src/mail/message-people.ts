import type { Contact, Message, Thread } from "@avazal/schema/mail";
import { dayRange } from "@/mail/mail-time";
import { isSelf } from "@/mail/thread";

export const firstName = (contact: Contact) =>
  contact.name.split(" ")[0] || contact.email;

export const senderLabel = (contact: Contact, self: Contact) =>
  isSelf(self, contact) ? "You" : contact.name;

const distinct = (contacts: readonly Contact[]) =>
  contacts.filter(
    (contact, index) =>
      contacts.findIndex((other) => other.email === contact.email) === index
  );

export const selfLast = (contacts: readonly Contact[], self: Contact) => {
  const unique = distinct(contacts);
  return [
    ...unique.filter((contact) => !isSelf(self, contact)),
    ...unique.filter((contact) => isSelf(self, contact)),
  ];
};

const shortNames = (contacts: readonly Contact[], self: Contact) =>
  selfLast(contacts, self).map((contact) =>
    isSelf(self, contact) ? "you" : firstName(contact)
  );

const joinWithAnd = (names: readonly string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : names.join("");

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

const senderNames = (messages: readonly Message[], self: Contact) =>
  shortNames(
    messages.map((message) => message.from),
    self
  ).join(", ");

export const foldSummary = (messages: readonly Message[], self: Contact) => {
  const first = messages[0];
  const last = messages.at(-1);
  const range =
    first && last ? ` · ${dayRange(first.sentAt, last.sentAt)}` : "";
  return {
    count: plural(messages.length, "more message"),
    detail: `${senderNames(messages, self)}${range}`,
  };
};

const otherSenders = (thread: Thread, self: Contact) =>
  distinct(thread.messages.map((message) => message.from)).filter(
    (contact) => !isSelf(self, contact)
  );

export const participantsSummary = (
  thread: Thread,
  self: Contact
): string | null => {
  if (thread.messages.length < 2 || otherSenders(thread, self).length < 2) {
    return null;
  }
  const files = thread.messages.flatMap((message) => message.attachments);
  return [
    joinWithAnd(shortNames(thread.participants, self)),
    plural(thread.messages.length, "message"),
    files.length > 0 ? plural(files.length, "file") : null,
  ]
    .filter((part) => part !== null)
    .join(" · ");
};

export const recipientsLine = (
  message: Message,
  self: Contact,
  nameOf: (contact: Contact) => string
) => {
  const label = (contacts: readonly Contact[]) =>
    contacts
      .map((contact) => (isSelf(self, contact) ? "you" : nameOf(contact)))
      .join(", ");
  const to = `to ${label(message.to)}`;
  return message.cc.length > 0 ? `${to} · cc ${label(message.cc)}` : to;
};

const fullName = (contact: Contact) => contact.name;

export const expandedRecipients = (message: Message, self: Contact) =>
  recipientsLine(message, self, message.cc.length > 0 ? firstName : fullName);
