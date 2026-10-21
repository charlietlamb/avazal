import { describe, expect, test } from "bun:test";
import { rankContacts, type SearchCandidate } from "../src/domain/search-rank";

const at = (day: number) => new Date(Date.UTC(2026, 9, day));

const candidate = (
  id: string,
  name: string | null,
  address: string,
  extra: Partial<SearchCandidate> = {}
): SearchCandidate => ({
  id,
  name,
  address,
  strength: "weak",
  lastInteractionAt: at(1),
  hidden: false,
  ...extra,
});

const ids = (query: string, candidates: readonly SearchCandidate[]) =>
  rankContacts(query, candidates).map((match) => match.id);

describe("rankContacts", () => {
  test("ma: exact address, then address prefix, then name prefix, then word prefix", () => {
    expect(
      ids("ma", [
        candidate("word", "Lena Marsh", "lena@ink.test"),
        candidate("name", "Maya Chen", "chen@northbeam.vc"),
        candidate("prefix", "Sam Ortiz", "mark@ortiz.test"),
        candidate("exact", null, "ma"),
        candidate("none", "Priya Shah", "priya@foundry.co"),
      ])
    ).toEqual(["exact", "prefix", "name", "word"]);
  });

  test("ties break by strength, then by the latest interaction", () => {
    expect(
      ids("ma", [
        candidate("weak-new", "Mara One", "one@x.test", {
          lastInteractionAt: at(9),
        }),
        candidate("strong", "Mara Two", "two@x.test", { strength: "strong" }),
        candidate("weak-old", "Mara Three", "three@x.test"),
        candidate("good", "Mara Four", "four@x.test", { strength: "good" }),
      ])
    ).toEqual(["strong", "good", "weak-new", "weak-old"]);
  });

  test("hidden contacts never appear", () => {
    expect(
      ids("maya", [
        candidate("hidden", "Maya Chen", "maya@northbeam.vc", { hidden: true }),
      ])
    ).toEqual([]);
  });

  test("a contact with two matching addresses shows once, at its best address", () => {
    expect(
      rankContacts("maya@", [
        candidate("maya", "Maya Chen", "chen@northbeam.vc"),
        candidate("maya", "Maya Chen", "maya@northbeam.vc"),
      ])
    ).toEqual([
      expect.objectContaining({ id: "maya", address: "maya@northbeam.vc" }),
    ]);
  });

  test("matching ignores case and surrounding space, and returns at most eight", () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      candidate(`c${index}`, `Mo ${index}`, `m${index}@x.test`)
    );
    expect([
      ids("  MAYA ", [candidate("maya", "Maya Chen", "maya@northbeam.vc")]),
      rankContacts("mo", many).length,
      ids("", many),
    ]).toEqual([["maya"], 8, []]);
  });
});
