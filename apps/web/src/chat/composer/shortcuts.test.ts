import { describe, expect, test } from "bun:test";
import {
  type BlockShortcut,
  blockShortcut,
  type InlineShortcut,
  inlineShortcut,
} from "@/chat/composer/shortcuts";

describe("blockShortcut", () => {
  test.each<[string, BlockShortcut]>([
    ["- ", { kind: "bullet", prefix: 2 }],
    ["* ", { kind: "bullet", prefix: 2 }],
    ["1. ", { kind: "ordered", prefix: 3 }],
    ["> ", { kind: "quote", prefix: 2 }],
    ["```", { kind: "code", prefix: 3 }],
    ["-\u00a0", { kind: "bullet", prefix: 2 }],
  ])("%p at the start of a line", (line, expected) => {
    expect(blockShortcut(line)).toEqual(expected);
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

describe("inlineShortcut", () => {
  test.each<[string, InlineShortcut]>([
    ["say *hi there*", { inner: "hi there", start: 4, style: "bold" }],
    ["_soft_", { inner: "soft", start: 0, style: "italic" }],
    ["was ~wrong~", { inner: "wrong", start: 4, style: "strike" }],
    ["run `bun x`", { inner: "bun x", start: 4, style: "code" }],
    ["(*a*", { inner: "a", start: 1, style: "bold" }],
  ])("%p closes a span", (text, expected) => {
    expect(inlineShortcut(text)).toEqual(expected);
  });

  test.each([
    "a*b*",
    "* not *",
    "**",
    "snake_case_name",
    "2*3",
  ])("%p is left alone", (text) => {
    expect(inlineShortcut(text)).toBeNull();
  });
});
