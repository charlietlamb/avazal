import { describe, expect, test } from "bun:test";
import type { ActorPerson } from "@/ledger/api/contract/person";
import { chainPeopleLabel } from "@/ledger/features/chains/chain-people-label";

const people = (...names: string[]) =>
  names.map((name, index): ActorPerson => ({ id: `p${index}`, name }));

describe("chainPeopleLabel", () => {
  test("names one person by first name", () => {
    expect(chainPeopleLabel(people("Charlie Lamb"))).toBe("Charlie");
  });

  test("joins up to three names", () => {
    expect(chainPeopleLabel(people("Charlie Lamb", "Priya Shah"))).toBe(
      "Charlie and Priya"
    );
    expect(chainPeopleLabel(people("Charlie", "Priya", "Maya"))).toBe(
      "Charlie, Priya and Maya"
    );
  });

  test("counts the rest past three", () => {
    expect(chainPeopleLabel(people("Charlie", "Priya", "Maya", "Ana"))).toBe(
      "Charlie, Priya and 2 more"
    );
  });

  test("is empty without people", () => {
    expect(chainPeopleLabel([])).toBe("");
  });
});
