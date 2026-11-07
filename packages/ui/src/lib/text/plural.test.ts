import { describe, expect, test } from "bun:test";
import { plural, pluralForm } from "@avazal/ui/lib/text/plural";

describe("plural", () => {
  test("counts with the singular for one and adds s otherwise", () => {
    expect([
      plural(0, "reply", "replies"),
      plural(1, "reply", "replies"),
      plural(3, "file"),
    ]).toEqual(["0 replies", "1 reply", "3 files"]);
  });

  test("pluralForm returns the word alone", () => {
    expect([
      pluralForm(1, "person", "people"),
      pluralForm(2, "person", "people"),
      pluralForm(2, "block"),
    ]).toEqual(["person", "people", "blocks"]);
  });
});

describe("plural matches the hand-rolled count rule", () => {
  const counts = [0, 1, 2, 3, 11, 21, 100, 1234, -1, 1.5];
  test("for every noun the app pluralises", () => {
    for (const noun of ["guest", "comment", "hour", "minute", "second"]) {
      expect(counts.map((count) => plural(count, noun))).toEqual(
        counts.map((count) => `${count} ${count === 1 ? noun : `${noun}s`}`)
      );
    }
  });
});
