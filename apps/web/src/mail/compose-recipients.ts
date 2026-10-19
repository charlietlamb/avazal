import type { InboxPage } from "@avazal/schema/mail";
import type { ThreadDetail } from "@avazal/schema/mail-ai";
import {
  type Address,
  formatAddress,
  parseAddress,
  parseAddressList,
  senderName,
} from "@/mail/addresses";

const sameEmail = (left: string, right: string) =>
  left.toLowerCase() === right.toLowerCase();

const pageAddresses = (page: InboxPage): readonly Address[] =>
  page.threads.map((thread) => ({
    name: senderName(thread.from, thread.fromEmail),
    email: thread.fromEmail.toLowerCase(),
  }));

const detailAddresses = (detail: ThreadDetail): readonly Address[] =>
  detail.messages.flatMap((message) => [
    {
      name: senderName(message.from, message.fromEmail),
      email: message.fromEmail.toLowerCase(),
    },
    ...parseAddressList(message.to),
    ...parseAddressList(message.cc),
  ]);

export const knownContacts = ({
  details,
  pages,
}: {
  readonly details: readonly ThreadDetail[];
  readonly pages: readonly InboxPage[];
}): readonly Address[] => {
  const self = pages.flatMap((page) =>
    page.mailboxes.flatMap((mailbox) => (mailbox.email ? [mailbox.email] : []))
  );
  const contacts = [
    ...pages.flatMap(pageAddresses),
    ...details.flatMap(detailAddresses),
  ].filter(
    (contact) =>
      contact.email !== "" && !self.some((own) => sameEmail(own, contact.email))
  );
  return contacts.filter(
    (contact, index) =>
      contacts.findIndex((other) => sameEmail(other.email, contact.email)) ===
      index
  );
};

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const TRAILING_SEPARATORS = /[\s,;]+$/;
const WHITESPACE = /\s+/;

const only = <A>(matches: readonly A[]) =>
  matches.length === 1 ? (matches[0] ?? null) : null;

const byName = (known: readonly Address[], query: string) => {
  const name = query.toLowerCase();
  const exact = known.filter((contact) => contact.name.toLowerCase() === name);
  if (exact.length > 0) {
    return only(exact);
  }
  return only(
    known.filter((contact) =>
      contact.name
        .toLowerCase()
        .split(WHITESPACE)
        .some((part) => part.startsWith(name))
    )
  );
};

export const resolveRecipient = (
  text: string,
  known: readonly Address[]
): Address | null => {
  const query = text.replace(TRAILING_SEPARATORS, "").trim();
  if (query === "") {
    return null;
  }
  const typed = parseAddress(query);
  if (EMAIL.test(typed.email)) {
    return (
      known.find((contact) => sameEmail(contact.email, typed.email)) ?? typed
    );
  }
  return byName(known, query);
};

export const withRecipient = (
  recipients: readonly string[],
  contact: Address
): readonly string[] =>
  recipients.some((recipient) =>
    sameEmail(parseAddress(recipient).email, contact.email)
  )
    ? recipients
    : [...recipients, formatAddress(contact)];

export interface KeyPress {
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly key: string;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

export type RecipientKeyAction =
  | { readonly kind: "ignore" }
  | { readonly kind: "reject" }
  | { readonly kind: "set"; readonly recipients: readonly string[] };

const IGNORE: RecipientKeyAction = { kind: "ignore" };

export const isPlainEnter = (press: KeyPress) =>
  press.key === "Enter" &&
  !(press.metaKey || press.ctrlKey || press.altKey || press.shiftKey);

export const recipientKeyAction = (
  press: KeyPress,
  text: string,
  recipients: readonly string[],
  known: readonly Address[]
): RecipientKeyAction => {
  if (press.key === "Backspace" && text === "" && recipients.length > 0) {
    return { kind: "set", recipients: recipients.slice(0, -1) };
  }
  if (!isPlainEnter(press) || text.trim() === "") {
    return IGNORE;
  }
  const contact = resolveRecipient(text, known);
  return contact
    ? { kind: "set", recipients: withRecipient(recipients, contact) }
    : { kind: "reject" };
};
