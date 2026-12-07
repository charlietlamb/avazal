import { Array as Arr, Order } from "effect";
import type {
  DirectoryPerson,
  PeopleDirectory,
} from "../../schema/people-directory";
import {
  MAX_PEOPLE,
  type NamedPerson,
  type PeopleResult,
} from "../../schema/people-find";

type NamedResult = Pick<PeopleResult, "match"> & {
  readonly people: readonly NamedPerson[];
};

const WHITESPACE = /\s+/;

const handleOf = (actor: string) => actor.slice(actor.lastIndexOf(":") + 1);

const MARKS = /\p{M}/gu;

const caseFolded = (text: string) => text.normalize("NFKC").toLowerCase();

const folded = (text: string) =>
  caseFolded(text).normalize("NFD").replace(MARKS, "");

const haystackOf = ({ name, email, accounts }: DirectoryPerson) =>
  folded(
    [
      name,
      email,
      ...accounts.flatMap(({ actor, name }) => [handleOf(actor), name]),
    ]
      .filter(Boolean)
      .join(" ")
  );

const named = ({ image: _, ...person }: DirectoryPerson): NamedPerson => person;

export const peopleNamed = (
  { items }: PeopleDirectory,
  query: string
): NamedResult => {
  const wanted = folded(query);
  const words = wanted.split(WHITESPACE).filter(Boolean);
  const found =
    words.length === 0
      ? []
      : items.filter((person) => {
          const haystack = haystackOf(person);
          return words.every((word) => haystack.includes(word));
        });
  const byEmail = found.filter(
    (person) =>
      person.member &&
      person.personId &&
      caseFolded(person.email ?? "") === caseFolded(query)
  );
  if (byEmail.length === 1) {
    return { match: "exact", people: byEmail.map(named) };
  }
  const exactNameFirst = Order.mapInput(
    Order.boolean,
    (person: DirectoryPerson) => folded(person.name) !== wanted
  );
  return {
    match: "candidates",
    people: Arr.sort(found, exactNameFirst).slice(0, MAX_PEOPLE).map(named),
  };
};
