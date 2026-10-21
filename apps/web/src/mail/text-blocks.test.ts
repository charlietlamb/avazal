import { describe, expect, test } from "bun:test";
import { textBlocks } from "@/mail/text-blocks";

describe("textBlocks", () => {
  test("splits paragraphs on blank lines and keeps line breaks inside them", () => {
    expect(textBlocks("Hi all,\n\nBest,\nCharlie")).toEqual([
      { kind: "paragraph", text: "Hi all," },
      { kind: "paragraph", text: "Best,\nCharlie" },
    ]);
  });

  test("reads a paragraph of dashed lines as a list", () => {
    expect(textBlocks("– Harbor pilot signed\n– 3 new logos")).toEqual([
      { kind: "list", items: ["– Harbor pilot signed", "– 3 new logos"] },
    ]);
  });

  test("drops empty paragraphs", () => {
    expect(textBlocks("One\n\n\n\nTwo\n")).toEqual([
      { kind: "paragraph", text: "One" },
      { kind: "paragraph", text: "Two\n" },
    ]);
  });
});
