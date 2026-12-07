import { expect, test } from "bun:test";
import type { Person } from "@/ledger/api/contract/person";
import {
  type Suggestion,
  suggestedFirst,
  suggestedMatches,
} from "@/ledger/features/people/suggested-matches";

const person = (id: string, key: string, personId?: string) =>
  ({
    id,
    name: id,
    member: false,
    team: false,
    accounts: [{ key, handle: id, kind: "github" }],
    ...(personId ? { personId } : {}),
  }) as unknown as Person;

const ada = person("per_ada", "slack:user:T1:U1", "per_ada");
const adaGithub = person("per_gh_ada", "github:user:ada-gh");
const bob = person("per_bob", "slack:user:T1:U2", "per_bob");
const cy = person("per_cy", "github:user:cy");
const people = [bob, cy, adaGithub, ada];

const suggestion = {
  actor: "github:user:ada-gh",
  personId: "per_ada",
} as Suggestion;

test("a suggestion pairs the unlinked account with the person it may be", () => {
  expect(suggestedMatches(people, [suggestion])).toEqual([
    { suggestion, account: adaGithub, person: ada },
  ]);
});

test("the picker lists a suggested match first from either side", () => {
  const matches = suggestedMatches(people, [suggestion]);
  const others = (self: Person) => people.filter((p) => p.id !== self.id);
  expect(suggestedFirst(ada, others(ada), matches)[0]).toBe(adaGithub);
  expect(suggestedFirst(adaGithub, others(adaGithub), matches)[0]).toBe(ada);
  expect(suggestedFirst(bob, others(bob), matches)).toEqual(others(bob));
});
