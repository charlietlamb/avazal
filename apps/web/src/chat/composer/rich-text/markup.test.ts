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

  test("plain text has no formatting", () => {
    expect(hasFormatting(parseMarkup("hi @maya\nsee you"))).toBe(false);
    expect(hasFormatting(parseMarkup("hi *maya*"))).toBe(true);
    expect(hasFormatting(parseMarkup("> hi"))).toBe(true);
  });

  test.each([
    ["1. alpha\n  1. beta\n2. gamma", [0, 0, 1]],
    ["3) alpha\n  5) beta\n4) gamma", [2, 4, 3]],
    ["7. alpha\n8. beta", [6]],
    ["1. alpha\n1. beta", [0]],
    ["1. alpha\n  - beta\n2. gamma", [0, 0, 1]],
    ["9. alpha\n\n1. beta", [8, 0]],
    ["0. alpha", [0]],
    ["9007199254740992. alpha", [0]],
  ] as const)("preserves starting numbers in %p", (input, offsets) => {
    const lists = parseMarkup(input).blocks.filter(
      (block) => block._tag === "List"
    );
    expect(lists.map((list) => list.offset ?? 0)).toEqual([...offsets]);
  });

  test("an ordered list resumes at each depth after nested items", () => {
    expect(
      parseMarkup("1. alpha\n  1. beta\n    1. deep\n  2. delta\n2. gamma")
    ).toEqual({
      blocks: [
        { _tag: "List", style: "ordered", indent: 0, items: [[text("alpha")]] },
        { _tag: "List", style: "ordered", indent: 1, items: [[text("beta")]] },
        { _tag: "List", style: "ordered", indent: 2, items: [[text("deep")]] },
        {
          _tag: "List",
          style: "ordered",
          indent: 1,
          offset: 1,
          items: [[text("delta")]],
        },
        {
          _tag: "List",
          style: "ordered",
          indent: 0,
          offset: 1,
          items: [[text("gamma")]],
        },
      ],
    });
  });

  test("consecutive items continue from the resumed list's starting number", () => {
    const lists = parseMarkup("1. alpha\n  1. beta\n2. gamma\n3. delta").blocks;
    expect(lists.at(-1)).toEqual({
      _tag: "List",
      style: "ordered",
      indent: 0,
      offset: 1,
      items: [[text("gamma")], [text("delta")]],
    });
  });
});
