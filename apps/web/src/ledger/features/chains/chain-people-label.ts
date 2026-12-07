import type { ActorPerson } from "@/ledger/api/contract/person";

const MAX_NAMED = 3;

const names = new Intl.ListFormat("en-GB", {
  style: "long",
  type: "conjunction",
});

const firstName = (person: ActorPerson) => person.name.split(" ")[0] ?? "";

export const chainPeopleLabel = (people: readonly ActorPerson[]) => {
  if (people.length <= MAX_NAMED) {
    return names.format(people.map(firstName));
  }
  const named = people.slice(0, MAX_NAMED - 1).map(firstName);
  return names.format([...named, `${people.length - named.length} more`]);
};
