import { describe, expect, test } from "bun:test";
import { shingles } from "./shingles";
import { SPLITS, type SyntheticSplit } from "./splits";

const names = (split: SyntheticSplit) =>
  SPLITS[split].domains.map(({ name }) => name);
const overlap = (a: Iterable<string>, b: Set<string>) =>
  [...a].filter((value) => b.has(value));

describe("sealed split", () => {
  test.each([
    "dev",
    "test",
    "confirm",
  ] as const)("shares no domain name or five-word shingle with %s", (other) => {
    expect(overlap(names("sealed"), new Set(names(other)))).toEqual([]);
    expect(overlap(shingles("sealed"), shingles(other))).toEqual([]);
  });

  test("defines every template kind the test split defines", () => {
    expect(Object.keys(SPLITS.sealed.templates).sort()).toEqual(
      Object.keys(SPLITS.test.templates).sort()
    );
  });
});
