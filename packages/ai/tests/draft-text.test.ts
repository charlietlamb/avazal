import { describe, expect, test } from "bun:test";
import { sentAsSuggested } from "../src/domain/draft-text";

const DRAFT = "Hi Maya, the 50-seat tier is {{gap:1}}. Talk {{gap:2}}?";

describe("sentAsSuggested", () => {
  test("filling every gap is not an edit, with or without gap values", () => {
    const sent =
      "Hi Maya, the 50-seat tier is $900 a month. Talk Thursday at 3?";
    expect(sentAsSuggested(DRAFT, { "1": "$900 a month" }, sent)).toBe(true);
    expect(sentAsSuggested(DRAFT, {}, sent)).toBe(true);
  });

  test("whitespace differences are not an edit", () => {
    expect(
      sentAsSuggested(
        "Thanks!\n\nSee you {{gap:1}}.",
        {},
        "Thanks!  See you Monday."
      )
    ).toBe(true);
  });

  test("changing the surrounding text is an edit", () => {
    expect(
      sentAsSuggested(
        DRAFT,
        {},
        "Hey Maya, the 50-seat tier is $900. Talk Thursday?"
      )
    ).toBe(false);
  });

  test("a gap value that differs from what was sent is an edit", () => {
    expect(
      sentAsSuggested(
        DRAFT,
        { "1": "$900" },
        "Hi Maya, the 50-seat tier is $950. Talk Thursday?"
      )
    ).toBe(false);
  });
});
