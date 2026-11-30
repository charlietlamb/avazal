import { describe, expect, test } from "bun:test";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { growth, LINEAR_GROWTH } from "@avazal/schema/testing/growth";
import { FastCheck as fc } from "effect";
import {
  type Mentionable,
  mentionMatcher,
} from "@/chat/composer/mentions/paste-mentions";

const SEED = 20_261_129;
const PEOPLE = 10_000;

const person = (index: number): Mentionable => ({
  label: `person${index}`,
  priority: index % 3,
  token: { _tag: "MemberMention", memberId: `U${index}` as ExternalId },
});

const directory = Array.from({ length: PEOPLE }, (_, index) => person(index));
const match = mentionMatcher(directory);

const rejoined = (text: string) =>
  match(text)
    .map((piece) => (piece._tag === "Text" ? piece.text : `@${piece.label}`))
    .join("");

describe("paste mentions in a large workspace", () => {
  test("pasted text survives splitting unchanged", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.oneof(
            fc.constantFrom(" ", "\n", "(", "@", ".", "hi", "@@"),
            fc.nat(PEOPLE + 50).map((index) => `@person${index}`)
          ),
          { maxLength: 60 }
        ),
        (pieces) => {
          const text = pieces.join("");
          expect(rejoined(text)).toBe(text);
        }
      ),
      { seed: SEED, numRuns: 200 }
    );
  });

  test("100 KB with a mention on every line matches 10k people in linear time", () => {
    const pasted = (lines: number) =>
      Array.from(
        { length: lines },
        (_, index) => `line ${index} cc @person${index * 7} thanks`
      ).join("\n");
    expect(
      growth((scale) => {
        const text = pasted(120 * scale);
        return () => match(text);
      })
    ).toBeLessThan(LINEAR_GROWTH);
    expect(
      match(pasted(1200)).filter((piece) => piece._tag === "Mention")
    ).toHaveLength(1200);
  });
});
