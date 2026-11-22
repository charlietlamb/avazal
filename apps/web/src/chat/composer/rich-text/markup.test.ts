import { describe, expect, test } from "bun:test";
import {
  type BlockKind,
  blockShortcut,
  hasFormatting,
  parseMarkup,
} from "@/chat/composer/rich-text/markup";

const text = (value: string) => ({ _tag: "Text" as const, text: value });

describe("blockShortcut", () => {
  test.each<[string, BlockKind]>([
    ["- ", "bullet"],
    ["* ", "bullet"],
    ["1. ", "ordered"],
    ["> ", "quote"],
    ["```", "code"],
    ["-\u00a0", "bullet"],
    ["\u200b```", "code"],
  ])("%p at the start of a line", (line, expected) => {
    expect(blockShortcut(line)).toBe(expected);
  });

  test.each([
    "a - ",
    "2. ",
    "-",
    ">quote",
    "``",
  ])("%p is plain text", (line) => {
    expect(blockShortcut(line)).toBeNull();
  });
});

describe("parseMarkup", () => {
  test("a fenced block between lines becomes a code block", () => {
    expect(
      parseMarkup(
        "Quick call:\n```\nTwo options:\n(a) keep\n```\n*Leaning (a)*"
      )
    ).toEqual({
      blocks: [
        { _tag: "Section", inlines: [text("Quick call:")] },
        { _tag: "Code", inlines: [text("Two options:\n(a) keep")] },
        {
          _tag: "Section",
          inlines: [
            { _tag: "Text", text: "Leaning (a)", style: { bold: true } },
          ],
        },
      ],
    });
  });

  test("fences on one line and text around them", () => {
    expect(parseMarkup("run ```bun x``` now")).toEqual({
      blocks: [
        { _tag: "Section", inlines: [text("run ")] },
        { _tag: "Code", inlines: [text("bun x")] },
        { _tag: "Section", inlines: [text(" now")] },
      ],
    });
  });

  test("an unclosed fence stays as text", () => {
    expect(parseMarkup("```\nnot code")).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [text("```"), text("\n"), text("not code")],
        },
      ],
    });
  });

  test("lists and quotes group consecutive lines", () => {
    expect(parseMarkup("- one\n- *two*\n  - deep\n1. first\n> a\n> b")).toEqual(
      {
        blocks: [
          {
            _tag: "List",
            style: "bullet",
            indent: 0,
            items: [
              [text("one")],
              [{ _tag: "Text", text: "two", style: { bold: true } }],
            ],
          },
          { _tag: "List", style: "bullet", indent: 1, items: [[text("deep")]] },
          {
            _tag: "List",
            style: "ordered",
            indent: 0,
            items: [[text("first")]],
          },
          { _tag: "Quote", inlines: [text("a"), text("\n"), text("b")] },
        ],
      }
    );
  });

  test("list items nest at most one level below the item above", () => {
    expect(
      parseMarkup(
        "    - orphan\n- one\n        - deep\n          - deeper"
      ).blocks.map((block) => (block._tag === "List" ? block.indent : null))
    ).toEqual([0, 1, 2]);
  });

  test("plain text has no formatting", () => {
    expect(hasFormatting(parseMarkup("hi @maya\nsee you"))).toBe(false);
    expect(hasFormatting(parseMarkup("hi *maya*"))).toBe(true);
    expect(hasFormatting(parseMarkup("> hi"))).toBe(true);
  });
});
