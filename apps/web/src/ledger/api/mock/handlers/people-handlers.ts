import type { Identities } from "@/ledger/api/contract/person";
import { found, type Handlers } from "@/ledger/api/mock/handler";
import type { MockStore } from "@/ledger/api/mock/store";

const replaceIdentities = (store: MockStore, identities: Identities) => {
  store.identities = identities;
  return identities;
};

export const peopleHandlers = {
  "people.list": (store, { q }) => ({
    items: store.people.filter(
      (person) =>
        person.accounts.length > 0 &&
        (q === undefined || person.name.toLowerCase().includes(q.toLowerCase()))
    ),
  }),
  "people.get": (store, { id }) =>
    found(
      "people.get",
      store.people.find((person) => person.id === id),
      id
    ),
  "identities.list": (store) => store.identities,
  "identities.dismiss": (store, { id }) =>
    replaceIdentities(store, {
      ...store.identities,
      suggestions: store.identities.suggestions.filter(
        (suggestion) => suggestion.id !== id
      ),
    }),
  "people.link": (store, { accountKey, personId }) => {
    const { identities } = store;
    const account = found(
      "people.link",
      [
        ...identities.unlinked,
        ...identities.suggestions.map((suggestion) => suggestion.account),
      ].find((candidate) => candidate.key === accountKey),
      accountKey
    );
    const person = found(
      "people.link",
      store.people.find((candidate) => candidate.id === personId),
      personId
    );
    const existing = identities.linked.find(
      (entry) => entry.person.id === personId
    );
    const linked = existing
      ? identities.linked.map((entry) =>
          entry === existing
            ? { ...entry, accounts: [...entry.accounts, account] }
            : entry
        )
      : [
          ...identities.linked,
          { person: { id: person.id, name: person.name }, accounts: [account] },
        ];
    store.people = store.people.map((candidate) =>
      candidate.id === personId
        ? { ...candidate, accounts: [...candidate.accounts, account] }
        : candidate
    );
    return replaceIdentities(store, {
      linked,
      suggestions: identities.suggestions.filter(
        (suggestion) => suggestion.account.key !== accountKey
      ),
      unlinked: identities.unlinked.filter(
        (candidate) => candidate.key !== accountKey
      ),
    });
  },
} satisfies Partial<Handlers>;
