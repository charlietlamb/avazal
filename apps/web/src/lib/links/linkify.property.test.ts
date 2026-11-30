import { describe, expect, test } from "bun:test";
import { growth, LINEAR_GROWTH } from "@avazal/schema/testing/growth";
import { FastCheck as fc } from "effect";
import { linkSegments, linkUrl } from "@/lib/links/linkify";

const SEED = 20_261_129;
const PIECES = [
  "https://",
  "http://",
  "www.",
  "example.com",
  "/path",
  "?q=1",
  "#frag",
  "(",
  ")",
  "[",
  "]",
  "{",
  "}",
  ".",
  ",",
  "!",
  "'",
  '"',
  "*",
  "_",
  " ",
  "\n",
  "<",
  ">",
  "é",
  "😀",
  "。",
  "a",
];
const linkish = fc.oneof(
  fc
    .array(fc.constantFrom(...PIECES), { maxLength: 40 })
    .map((pieces) => pieces.join("")),
  fc.string({ unit: "binary", maxLength: 120 })
);

const PATHOLOGICAL: Readonly<Record<string, (size: number) => string>> = {
  "closing brackets": (size) => `https://a.co/${")".repeat(size)}`,
  "trailing dots": (size) => `https://a.co/${".".repeat(size)}x`,
  "mixed punctuation": (size) => `https://a.co/${".)]*_".repeat(size / 5)}`,
};

describe("linkSegments properties", () => {
  test("segments tile the text exactly and every link parses", () => {
    fc.assert(
      fc.property(linkish, (text) => {
        const segments = linkSegments(text);
        expect(segments.map((segment) => segment.text).join("")).toBe(text);
        for (const segment of segments) {
          expect(
            text.slice(segment.start, segment.start + segment.text.length)
          ).toBe(segment.text);
          if (segment.kind === "link") {
            expect(segment.href).toBe(linkUrl(segment.text) ?? "");
          }
        }
      }),
      { seed: SEED, numRuns: 2000 }
    );
  });

  test.each(
    Object.entries(PATHOLOGICAL)
  )("trims %s in linear time", (_, text) => {
    expect(
      growth((scale) => {
        const input = text(10_000 * scale);
        return () => linkSegments(input);
      })
    ).toBeLessThan(LINEAR_GROWTH);
  });
});
