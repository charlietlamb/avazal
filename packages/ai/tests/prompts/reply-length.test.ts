import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Draft } from "@avazal/schema/mail/ai";
import { Either, Schema } from "effect";
import { DraftCaseFile } from "../../evals/draft-case";
import { draftInput } from "../../evals/draft-input";
import { checkStyle } from "../../evals/draft-style";
import { checkDraft } from "../../src/domain/drafts/check-draft";
import {
  replyLength,
  replyStyle,
  withinLength,
} from "../../src/domain/replies/reply-style";

const words = (count: number) =>
  Array.from({ length: count }, (_, index) => `word${index}`).join(" ");

const gapsOf = (body: string) =>
  body.includes("{{gap:1}}")
    ? [{ id: 1, label: "Runway", question: "What is the runway?" }]
    : [];

const ruleOf = (
  body: string,
  sources: ReturnType<typeof draftInput>["sources"]
) =>
  Either.match(checkDraft(Draft.make({ body, gaps: gapsOf(body) }), sources), {
    onLeft: (failure) => failure.rule,
    onRight: () => "ok",
  });

describe("reply length", () => {
  test("one band settles a draft the old drafter target accepted and the old eval floor rejected", () => {
    const examples = [10, 10, 40].map((count) => ({
      text: words(count),
      toSender: true,
    }));
    const length = replyLength(replyStyle(examples));
    expect(length).toEqual({ target: 20, floor: 10, ceiling: 40 });
    const draft = words(8);
    expect(withinLength(draft, length)).toBe(false);
    expect(withinLength(words(10), length)).toBe(true);
    expect(
      checkStyle(
        { body: draft, recipient: "" },
        examples.map((example) => ({ body: example.text, recipient: "" })),
        "Sam Rivera"
      ).lengthWithinBounds
    ).toBe(false);
  });

  test("the drafter and the eval agree on draft-25's one-line runway reply", () => {
    const cases = Schema.decodeUnknownSync(DraftCaseFile)(
      JSON.parse(
        readFileSync(
          join(import.meta.dir, "..", "..", "evals", "drafts", "cases.json"),
          "utf8"
        )
      )
    );
    const runway = cases.find((c) => c.id === "draft-25");
    if (runway === undefined) {
      throw new Error("draft-25 is missing from the golden set");
    }
    const { sources } = draftInput(runway);
    const examples = runway.examples.map((example) => ({
      body: example.body,
      recipient: example.to.name ?? example.to.email,
    }));
    const verdict = (body: string) => ({
      drafter: ruleOf(body, sources),
      eval: checkStyle(
        { body, recipient: "Priya Nair" },
        examples,
        "Sam Rivera"
      ).lengthWithinBounds,
    });
    expect(
      verdict(
        "Hi Priya,\n\nThe post-launch runway number is {{gap:1}}.\n\nBest,\nSam"
      )
    ).toEqual({ drafter: "too_short", eval: false });
    expect(
      verdict(
        "Hi Priya,\n\nThanks for the nudge. The updated post-launch runway number is {{gap:1}}.\n\nBest,\nSam"
      )
    ).toEqual({ drafter: "ok", eval: true });
  });
});
