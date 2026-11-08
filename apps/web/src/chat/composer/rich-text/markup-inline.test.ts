import { describe, expect, test } from "bun:test";
import {
  closingSpan,
  type MarkupSpan,
  parseInlines,
} from "@/chat/composer/rich-text/markup-inline";

describe("closingSpan", () => {
  test.each<[string, MarkupSpan]>([
    ["say *hi there*", { inner: "hi there", start: 4, end: 14, style: "bold" }],
    ["_soft_", { inner: "soft", start: 0, end: 6, style: "italic" }],
    ["was ~wrong~", { inner: "wrong", start: 4, end: 11, style: "strike" }],
    ["run `bun x`", { inner: "bun x", start: 4, end: 11, style: "code" }],
    ["(*a*", { inner: "a", start: 1, end: 4, style: "bold" }],
    ["**strong**", { inner: "strong", start: 0, end: 10, style: "bold" }],
    ["\u200b and _it_", { inner: "it", start: 6, end: 10, style: "italic" }],
    ["\u200b_it_", { inner: "it", start: 1, end: 5, style: "italic" }],
  ])("%p closes a span", (text, expected) => {
    expect(closingSpan(text)).toEqual(expected);
  });

  test.each([
    "a*b*",
    "* not *",
    "**",
    "**bold*",
    "snake_case_name",
    "2*3",
    "``",
  ])("%p is left alone", (text) => {
    expect(closingSpan(text)).toBeNull();
  });
});

describe("parseInlines", () => {
  test("reads Slack markup into styled text", () => {
    expect(parseInlines("a *b* _c_ ~d~ `e *f*` **g**")).toEqual([
      { _tag: "Text", text: "a " },
      { _tag: "Text", text: "b", style: { bold: true } },
      { _tag: "Text", text: " " },
      { _tag: "Text", text: "c", style: { italic: true } },
      { _tag: "Text", text: " " },
      { _tag: "Text", text: "d", style: { strike: true } },
      { _tag: "Text", text: " " },
      { _tag: "Text", text: "e *f*", style: { code: true } },
      { _tag: "Text", text: " " },
      { _tag: "Text", text: "g", style: { bold: true } },
    ]);
  });

  test("nests styles and reads markdown links", () => {
    expect(parseInlines("*_both_* [docs](https://a.dev/x).")).toEqual([
      { _tag: "Text", text: "both", style: { bold: true, italic: true } },
      { _tag: "Text", text: " " },
      { _tag: "Link", url: "https://a.dev/x", text: "docs" },
      { _tag: "Text", text: "." },
    ]);
  });

  test("leaves unmatched markers and words with underscores as text", () => {
    expect(parseInlines("snake_case and 2*3 and *open")).toEqual([
      { _tag: "Text", text: "snake_case and 2*3 and *open" },
    ]);
  });
});
