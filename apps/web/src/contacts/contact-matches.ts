import type { ContactSummary } from "@avazal/schema/contacts/contacts";
import { labelRank, matchesWords } from "@avazal/schema/match";
import type { Address } from "@/mail/compose/recipients/addresses";

const SUGGESTION_LIMIT = 8;

const contactRank = (contact: ContactSummary, typed: string) =>
  Math.max(labelRank(contact.email, typed), labelRank(contact.name, typed));

export const contactsMatching =
  (typed: string) =>
  (contacts: readonly ContactSummary[]): readonly Address[] =>
    typed.trim() === ""
      ? []
      : contacts
          .map((contact) => ({ contact, rank: contactRank(contact, typed) }))
          .filter(({ rank }) => rank > 0)
          .toSorted(
            (left, right) =>
              right.rank - left.rank ||
              (right.contact.lastInteractionAt?.getTime() ?? 0) -
                (left.contact.lastInteractionAt?.getTime() ?? 0)
          )
          .slice(0, SUGGESTION_LIMIT)
          .map(({ contact: { name, email } }) => ({ name, email }));

export const withServerMatches = (
  local: readonly Address[],
  remote: readonly Address[],
  typed: string
): readonly Address[] => {
  const shown = new Set(local.map(({ email }) => email));
  return [
    ...local,
    ...remote.filter(
      ({ name, email }) => !shown.has(email) && matchesWords(typed, name, email)
    ),
  ].slice(0, SUGGESTION_LIMIT);
};

export const needsServerMatches = (local: readonly Address[]) =>
  local.length < SUGGESTION_LIMIT;
