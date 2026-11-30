import { describe, expect, test } from "bun:test";
import { growth, LINEAR_GROWTH } from "@avazal/schema/testing/growth";
import { FastCheck as fc } from "effect";
import { typedLink } from "@/chat/composer/rich-text/links";
import { parseMarkup } from "@/chat/composer/rich-text/markup";
import { parseInlines } from "@/chat/composer/rich-text/markup-inline";

const SEED = 20_261_129;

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

const visibleLength = (text: string) =>
  parseInlines(text).reduce(
    (total, inline) =>
      total +
      (inline._tag === "Text" ? inline.text.length : 0) +
      (inline._tag === "Link" ? (inline.text ?? inline.url).length : 0),
    0
  );

describe("composer markup at scale", () => {
  test.each<[string, (size: number) => string]>([
    ["unmatched bold openers", (size) => "*a ".repeat(size)],
    ["unmatched code openers", (size) => "`a ".repeat(size)],
    ["one long line of underscores", (size) => `_${"x_ ".repeat(size)}`],
  ])("%p parse in linear time", (_, markup) => {
    expect(
      growth((scale) => {
        const text = markup(1500 * scale);
        return () => parseInlines(text);
      })
    ).toBeLessThan(LINEAR_GROWTH);
  });

  test("a typed link followed by a long punctuation run is trimmed in linear time", () => {
    expect(
      growth((scale) => {
        const text = `x https://a.co/${".".repeat(4000 * scale)}x `;
        return () => typedLink(text);
      })
    ).toBeLessThan(LINEAR_GROWTH);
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
