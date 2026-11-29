import { describe, expect, test } from "bun:test";
import { FastCheck as fc } from "effect";
import { typedLink } from "@/chat/composer/rich-text/links";
import { parseMarkup } from "@/chat/composer/rich-text/markup";
import { parseInlines } from "@/chat/composer/rich-text/markup-inline";

const SEED = 20_261_129;
const LINEAR_BUDGET_MS = 250;

const PIECES = [
  "*",
  "**",
  "_",
  "~",
  "~~",
  "`",
  " ",
  "\n",
  "a",
  "b c",
  ".",
  ")",
  "(",
  "https://a.co/x",
  "@maya",
];

const elapsed = (run: () => unknown) => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

const visibleLength = (text: string) =>
  parseInlines(text).reduce(
    (total, inline) =>
      total +
      (inline._tag === "Text" ? inline.text.length : 0) +
      (inline._tag === "Link" ? (inline.text ?? inline.url).length : 0),
    0
  );

describe("composer markup at scale", () => {
  test.each([
    ["unmatched bold openers", "*a ".repeat(13_333)],
    ["unmatched code openers", "`a ".repeat(13_333)],
    ["one long line of underscores", `_${"x_ ".repeat(20_000)}`],
  ])("%p parse in linear time", (_, text) => {
    expect(elapsed(() => parseInlines(text))).toBeLessThan(LINEAR_BUDGET_MS);
  });

  test("a typed link followed by a long punctuation run is trimmed quickly", () => {
    const text = `x https://a.co/${".".repeat(40_000)}x `;
    expect(elapsed(() => typedLink(text))).toBeLessThan(LINEAR_BUDGET_MS);
    expect(typedLink("see https://a.co/x).) ")?.url).toBe("https://a.co/x");
  });

  test("random markup never throws and never invents text", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...PIECES), { maxLength: 200 }),
        (pieces) => {
          const text = pieces.join("");
          parseMarkup(text);
          expect(visibleLength(text)).toBeLessThanOrEqual(text.length);
        }
      ),
      { seed: SEED, numRuns: 300 }
    );
  });
});
