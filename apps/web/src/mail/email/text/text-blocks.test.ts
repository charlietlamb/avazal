import { describe, expect, test } from "bun:test";
import { textBlocks } from "@/mail/email/text/text-blocks";

describe("textBlocks", () => {
  test("splits paragraphs on blank lines and keeps line breaks inside them", () => {
    expect(textBlocks("Hi all,\n\nBest,\nCharlie")).toEqual([
      { kind: "paragraph", blankLines: 0, text: "Hi all," },
      { kind: "paragraph", blankLines: 0, text: "Best,\nCharlie" },
    ]);
  });

  test("reads a paragraph of dashed lines as a list", () => {
    expect(textBlocks("– Harbor pilot signed\n– 3 new logos")).toEqual([
      {
        kind: "list",
        blankLines: 0,
        items: ["– Harbor pilot signed", "– 3 new logos"],
      },
    ]);
  });

  test("keeps extra blank lines before a paragraph", () => {
    expect(textBlocks("One\n\n\n\nTwo\n")).toEqual([
      { kind: "paragraph", blankLines: 0, text: "One" },
      { kind: "paragraph", blankLines: 2, text: "Two\n" },
    ]);
  });

  test("ignores blank lines before the first paragraph", () => {
    expect(textBlocks("\n\n\nHello")).toEqual([
      { kind: "paragraph", blankLines: 0, text: "Hello" },
    ]);
  });

  test("keeps the indent on the first line after a blank line", () => {
    expect(
      textBlocks('Suggested change:\n\n  "Customer data\n  closure."')
    ).toEqual([
      { kind: "paragraph", blankLines: 0, text: "Suggested change:" },
      {
        kind: "paragraph",
        blankLines: 0,
        text: '  "Customer data\n  closure."',
      },
    ]);
  });
});
