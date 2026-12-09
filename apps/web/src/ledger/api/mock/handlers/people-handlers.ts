import { LATEST_TEXT_MAX } from "@avazal/ledger/schema/people-directory";
import type { Account, Identities } from "@/ledger/api/contract/person";
import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import {
  found,
  type Handlers,
  type HandlersOf,
} from "@/ledger/api/mock/handler";
import type { MockStore } from "@/ledger/api/mock/store";
import { mergedPerson } from "@/ledger/queries/merge-people";

type PeopleServerHandlers = Pick<
  HandlersOf<DashboardOperations>,
  | "people.decide"
  | "people.directory"
  | "people.merge"
  | "people.suggestions"
  | "people.unlink"
>;

const SUGGESTED_CONFIDENCE = 0.6;
const SUGGESTED_METHOD = "match-nearphoto-nameprefix";

const toEntry = ({ key, handle, tier }: Account) => ({
  actor: key,
  name: handle,
  ...(tier ? { tier } : {}),
});

const replaceIdentities = (store: MockStore, identities: Identities) => {
  store.identities = identities;
  return identities;
};

const dismissSuggestion = (store: MockStore, accountKey: string) => {
  const dismissed = store.identities.suggestions.filter(
    (suggestion) => suggestion.account.key === accountKey
  );
  store.people = [
    ...store.people,
    ...dismissed.map(({ account }) => ({
      id: `per_${account.handle}` as const,
      name: account.handle,
      team: false,
      member: false,
      accounts: [account],
    })),
  ];
  return replaceIdentities(store, {
    ...store.identities,
    suggestions: store.identities.suggestions.filter(
      (suggestion) => suggestion.account.key !== accountKey
    ),
  });
};

const linkAccount = (
  store: MockStore,
  { accountKey, personId }: { accountKey: string; personId: string }
) => {
  const { identities } = store;
  const account = found(
    "identities.link",
    [
      ...identities.unlinked,
      ...identities.suggestions.map((suggestion) => suggestion.account),
    ].find((candidate) => candidate.key === accountKey),
    accountKey
  );
  const person = found(
    "identities.link",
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
};

export const peopleHandlers = {
  "identities.list": (store) => store.identities,
  "identities.dismiss": (store, { id }) =>
    replaceIdentities(store, {
      ...store.identities,
      suggestions: store.identities.suggestions.filter(
        (suggestion) => suggestion.id !== id
      ),
    }),
  "identities.link": linkAccount,
} satisfies Partial<Handlers>;

const latestOf = (
  store: MockStore,
  person: { readonly id: string; readonly accounts: readonly Account[] }
) => {
  const keys = new Set(person.accounts.map((account) => account.key));
  const newest = store.events
    .filter(
      (event) =>
        event.person?.id === person.id ||
        (event.actor !== undefined && keys.has(event.actor))
    )
    .reduce<(typeof store.events)[number] | undefined>(
      (best, event) =>
        best === undefined || event.occurredAt > best.occurredAt ? event : best,
      undefined
    );
  return newest
    ? {
        id: newest.id,
        type: newest.type,
        title: newest.title,
        occurredAt: newest.occurredAt,
        ...(newest.text ? { text: newest.text.slice(0, LATEST_TEXT_MAX) } : {}),
        ...(newest.data ? { data: newest.data } : {}),
      }
    : undefined;
};

export const peopleServerHandlers: PeopleServerHandlers = {
  "people.directory": (store) => ({
    items: store.people
      .flatMap((stored) => {
        const {
          accounts: [first, ...rest],
          email,
          image,
          lastSeenAt,
          ...person
        } = stored;
        const latest = latestOf(store, stored);
        return first
          ? [
              {
                personId: person.id,
                name: person.name,
                member: person.member,
                team: person.team,
                accounts: [toEntry(first), ...rest.map(toEntry)] as const,
                ...(email ? { email } : {}),
                ...(image ? { image } : {}),
                ...(lastSeenAt ? { lastSeenAt } : {}),
                ...(latest ? { latest } : {}),
              },
            ]
          : [];
      })
      .concat(
        store.identities.suggestions.map(({ account }) => ({
          personId: `per_${account.handle}` as const,
          name: account.handle,
          member: false,
          team: false,
          accounts: [toEntry(account)] as const,
        }))
      ),
  }),
  "people.suggestions": (store) => ({
    items: store.identities.suggestions.map(({ account, person }) => ({
      actor: account.key,
      personId: person.id,
      tier: "inferred",
      confidence: SUGGESTED_CONFIDENCE,
      applied: false,
      method: SUGGESTED_METHOD,
    })),
  }),
  "people.unlink": (store, { actor, personId }) => {
    store.people = store.people.map((person) =>
      person.id === personId
        ? {
            ...person,
            accounts: person.accounts.filter(
              (account) => account.key !== actor
            ),
          }
        : person
    );
    return { actor, personId, outcome: { _tag: "skipped" } };
  },
  "people.merge": (store, { from, into }) => {
    const [source, target] = [from, into].map((id) =>
      found(
        "people.merge",
        store.people.find((person) => person.id === id),
        id
      )
    );
    const merged = { ...mergedPerson(source, target), id: target.id };
    store.people = store.people.flatMap((person) => {
      if (person === source) {
        return [];
      }
      return person === target ? [merged] : [person];
    });
    store.events = store.events.map((event) =>
      event.person?.id === source.id
        ? { ...event, person: { id: target.id, name: merged.name } }
        : event
    );
    return { from, into: target.id, moved: source.accounts.length };
  },
  "people.decide": (store, { actor, personId, decision }) => {
    if (decision === "confirm") {
      linkAccount(store, { accountKey: actor, personId });
    } else {
      dismissSuggestion(store, actor);
    }
    return { actor, personId, outcome: { _tag: "skipped" } };
  },
};
