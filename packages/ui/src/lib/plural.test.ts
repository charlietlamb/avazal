import { describe, expect, test } from "bun:test";
import { plural, pluralForm } from "@avazal/ui/lib/plural";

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
