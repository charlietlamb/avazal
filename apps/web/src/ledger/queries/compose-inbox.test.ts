import { expect, test } from "bun:test";
import type { PersonRef } from "@/ledger/api/contract/person";
import { type People, personOf } from "@/ledger/queries/compose-inbox";

const maya: PersonRef = { id: "per_maya", name: "Maya Patel" };
const people: People = new Map([[maya.id, maya]]);
const actor = "slack:user:T1:U07INES2KQ";

test("an asker reads as their linked person, then their stated name, then the key", () => {
  expect(
    personOf(people, { actor, person: maya.id, name: "Maya P" }).name
  ).toBe("Maya Patel");
  expect(personOf(people, { actor, name: "Ines Moreau" }).name).toBe(
    "Ines Moreau"
  );
  expect(personOf(people, { actor }).name).toBe("U07INES2KQ");
});
