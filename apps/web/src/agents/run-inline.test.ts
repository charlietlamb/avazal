import { expect, test } from "bun:test";
import { paragraphsOf, parseInline } from "@/agents/run-inline";

test("splits code and links out of plain text", () => {
  expect(parseInline("Use `bun test` or [docs](https://a.co/x).")).toEqual([
    { kind: "text", text: "Use " },
    { kind: "code", text: "bun test" },
    { kind: "text", text: " or " },
    { kind: "link", text: "docs", href: "https://a.co/x" },
    { kind: "text", text: "." },
  ]);
});

test("leaves unbalanced markup as text", () => {
  expect(parseInline("a `b")).toEqual([{ kind: "text", text: "a `b" }]);
});

test("splits paragraphs on blank lines", () => {
  expect(paragraphsOf("one\n\n\ntwo\n")).toEqual(["one", "two"]);
});
