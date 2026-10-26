import { type Address, formatAddress, parseAddress } from "@/mail/addresses";

const sameEmail = (left: string, right: string) =>
  left.toLowerCase() === right.toLowerCase();

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const TRAILING_SEPARATORS = /[\s,;]+$/;
const WHITESPACE = /\s+/;

const only = <A>(matches: readonly A[]) =>
  matches.length === 1 ? (matches[0] ?? null) : null;

const startsWithQuery = (contact: Address, query: string) =>
  contact.email.startsWith(query) ||
  contact.name
    .toLowerCase()
    .split(WHITESPACE)
    .some((part) => part.startsWith(query));

const uniqueMatch = (known: readonly Address[], text: string) => {
  const query = text.toLowerCase();
  const exact = known.filter((contact) => contact.name.toLowerCase() === query);
  if (exact.length > 0) {
    return only(exact);
  }
  return only(known.filter((contact) => startsWithQuery(contact, query)));
};

const isEmailAddress = (text: string) =>
  EMAIL.test(parseAddress(text.replace(TRAILING_SEPARATORS, "").trim()).email);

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
  return uniqueMatch(known, query);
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

const isBareKey = (press: KeyPress) =>
  !(press.metaKey || press.ctrlKey || press.altKey || press.shiftKey);

export const isPlainEnter = (press: KeyPress) =>
  press.key === "Enter" && isBareKey(press);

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

export type SuggestionMove =
  | { readonly kind: "close" }
  | { readonly kind: "choose"; readonly index: number }
  | { readonly kind: "highlight"; readonly index: number };

export const suggestionMove = (
  press: KeyPress,
  index: number | null,
  count: number
): SuggestionMove | null => {
  if (count === 0 || !isBareKey(press)) {
    return null;
  }
  if (press.key === "Escape") {
    return { kind: "close" };
  }
  if (press.key === "Tab") {
    return { kind: "choose", index: index ?? 0 };
  }
  if (press.key === "ArrowDown") {
    return {
      kind: "highlight",
      index: index === null ? 0 : (index + 1) % count,
    };
  }
  if (press.key === "ArrowUp") {
    return {
      kind: "highlight",
      index: index === null ? count - 1 : (index - 1 + count) % count,
    };
  }
  return null;
};

export const suggestionHighlight = (
  text: string,
  suggestions: readonly Address[]
): number | null => {
  const query = text.replace(TRAILING_SEPARATORS, "").trim();
  if (query === "" || isEmailAddress(query)) {
    return null;
  }
  const match = uniqueMatch(suggestions, query);
  return match === null ? null : suggestions.indexOf(match);
};
