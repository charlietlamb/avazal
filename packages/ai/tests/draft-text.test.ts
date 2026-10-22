import { describe, expect, test } from "bun:test";
import { Draft, DraftId } from "@avazal/schema/mail-ai";
import { draftSummary, sentAsSuggested } from "../src/domain/draft-text";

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

  test("adjacent gaps each need at least one character", () => {
    expect(sentAsSuggested("At {{gap:1}}{{gap:2}}.", {}, "At 9am.")).toBe(true);
    expect(sentAsSuggested("At {{gap:1}}{{gap:2}}.", {}, "At 9.")).toBe(false);
    expect(sentAsSuggested("At {{gap:1}}.", {}, "At .")).toBe(false);
  });

  test("an adversarial near match with many gaps finishes quickly", () => {
    const gaps = Array.from({ length: 24 }, (_, id) => `{{gap:${id + 1}}}`);
    const draft = `x ${gaps.join(" x ")} y`;
    const sent = `${"x ".repeat(20_000)}z`;
    const started = performance.now();

    const result = sentAsSuggested(draft, {}, sent);

    expect(result).toBe(false);
    expect(performance.now() - started).toBeLessThan(200);
  });
});

describe("draftSummary preview", () => {
  test("previews the first line after the greeting, with gaps shown as an ellipsis", () => {
    const summary = draftSummary(
      DraftId.make("mdrf_preview"),
      {
        _tag: "Ready",
        draft: new Draft({
          body: "Hi Daniel,\n\nThe retention fee would be {{gap:1}} per month.",
          gaps: [{ id: 1, label: "amount", question: "What fee?" }],
        }),
      },
      null
    );
    expect([summary?.gaps, summary?.preview]).toEqual([
      1,
      "The retention fee would be … per month.",
    ]);
  });
});
