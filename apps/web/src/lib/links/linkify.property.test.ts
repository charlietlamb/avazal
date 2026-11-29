import { describe, expect, test } from "bun:test";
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

const LINEAR_BUDGET_MS = 250;
const PATHOLOGICAL: Readonly<Record<string, string>> = {
  "closing brackets": `https://a.co/${")".repeat(100_000)}`,
  "trailing dots": `https://a.co/${".".repeat(100_000)}x`,
  "mixed punctuation": `https://a.co/${".)]*_".repeat(20_000)}`,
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
    const start = performance.now();
    linkSegments(text);
    expect(performance.now() - start).toBeLessThan(LINEAR_BUDGET_MS);
  });
});
