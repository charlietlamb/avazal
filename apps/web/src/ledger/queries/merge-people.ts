import type { Person, PersonRef } from "@/ledger/api/contract/person";
import { bySource } from "@/ledger/lib/by-source";

const NAME_SOURCES: readonly string[] = ["slack", "linear", "gmail", "github"];

const sourceRank = (kind: string) => {
  const rank = NAME_SOURCES.indexOf(kind);
  return rank === -1 ? 0 : rank;
};

const rank = ({ member, name, accounts }: Person) => {
  if (member) {
    return -1;
  }
  const isHandle = accounts.some(({ handle }) => handle === name);
  return (
    (isHandle ? NAME_SOURCES.length : 0) +
    Math.min(...accounts.map(({ kind }) => sourceRank(kind)))
  );
};

export const mergedPerson = (
  source: Person,
  target: Person,
  id = target.id
): Person => {
  const best = rank(source) < rank(target) ? source : target;
  const image = best.image ?? target.image ?? source.image;
  const email = target.email ?? source.email;
  const lastSeenAt = [target.lastSeenAt, source.lastSeenAt]
    .filter((at) => at !== undefined)
    .sort()
    .at(-1);
  const latest = [target.latest, source.latest]
    .filter((event) => event !== undefined)
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .at(-1);
  const personId = target.personId ?? source.personId;
  return {
    id,
    name: best.name,
    member: source.member || target.member,
    team: source.team || target.team,
    accounts: bySource([...target.accounts, ...source.accounts]),
    ...(personId ? { personId } : {}),
    ...(email ? { email } : {}),
    ...(image ? { image } : {}),
    ...(lastSeenAt ? { lastSeenAt } : {}),
    ...(latest ? { latest } : {}),
  };
};

export const mergeInDirectory = <
  T extends { readonly items: readonly Person[] },
>(
  directory: T,
  from: string,
  into: string,
  id: string
): T => {
  const source = directory.items.find((person) => person.id === from);
  const target = directory.items.find((person) => person.id === into);
  if (!(source && target)) {
    return directory;
  }
  const merged = mergedPerson(source, target, id);
  return {
    ...directory,
    items: directory.items.flatMap((person) => {
      if (person === source) {
        return [];
      }
      return person === target ? [merged] : [person];
    }),
  };
};

type PersonId = PersonRef["id"];

export const renameInDirectory = <
  T extends { readonly items: readonly Person[] },
>(
  directory: T,
  from: string,
  to: string
): T => ({
  ...directory,
  items: directory.items.map((person) =>
    person.id === from
      ? { ...person, id: to, personId: to as PersonId }
      : person
  ),
});
