import { describe, expect, test } from "bun:test";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { FastCheck as fc } from "effect";
import {
  type Mentionable,
  mentionMatcher,
} from "@/chat/composer/mentions/paste-mentions";

const SEED = 20_261_129;
const PEOPLE = 10_000;
const BUDGET_MS = 500;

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

  test("100 KB with a mention on every line matches 10k people quickly", () => {
    const text = Array.from(
      { length: 1200 },
      (_, index) => `line ${index} cc @person${index * 7} thanks`
    ).join("\n");
    const start = performance.now();
    const mentions = match(text).filter((piece) => piece._tag === "Mention");
    expect(performance.now() - start).toBeLessThan(BUDGET_MS);
    expect(mentions).toHaveLength(1200);
  });
});
