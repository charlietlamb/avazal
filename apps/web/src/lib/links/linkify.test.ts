import { describe, expect, test } from "bun:test";
import { linkSegments, linkUrl } from "@/lib/links/linkify";

const links = (text: string) =>
  linkSegments(text).flatMap((segment) =>
    segment.kind === "link" ? [[segment.text, segment.href]] : []
  );

describe("linkUrl", () => {
  test.each<[string, string | null]>([
    ["https://a.co/x", "https://a.co/x"],
    [" http://a.co ", "http://a.co"],
    ["www.useautumn.com", "https://www.useautumn.com"],
    ["a.co", null],
    ["javascript:alert(1)", null],
    ["two words", null],
  ])("%p", (input, expected) => {
    expect(linkUrl(input)).toBe(expected);
  });
});

describe("linkSegments boundaries", () => {
  test.each<[string, readonly (readonly [string, string])[]]>([
    ["https://b.co.", [["https://b.co", "https://b.co"]]],
    ["www.a.co, then", [["www.a.co", "https://www.a.co"]]],
    ["WWW.Example.com", [["WWW.Example.com", "https://WWW.Example.com"]]],
    [
      "http://legacy.example.net",
      [["http://legacy.example.net", "http://legacy.example.net"]],
    ],
    ["(see https://x.co/a)", [["https://x.co/a", "https://x.co/a"]]],
    ["[https://x.co]", [["https://x.co", "https://x.co"]]],
    [
      "https://en.wikipedia.org/wiki/Rust_(programming_language).",
      [
        [
          "https://en.wikipedia.org/wiki/Rust_(programming_language)",
          "https://en.wikipedia.org/wiki/Rust_(programming_language)",
        ],
      ],
    ],
    ["(https://x.co/a_(b))", [["https://x.co/a_(b)", "https://x.co/a_(b)"]]],
    ['href="https://x.co/q"', [["https://x.co/q", "https://x.co/q"]]],
    ["https://x.co/path!?", [["https://x.co/path", "https://x.co/path"]]],
    ["*https://x.co/bold*", [["https://x.co/bold", "https://x.co/bold"]]],
    ["<https://x.co/angle>", [["https://x.co/angle", "https://x.co/angle"]]],
    [
      "https://例え.jp/パス、です",
      [["https://例え.jp/パス", "https://例え.jp/パス"]],
    ],
    ["awww.example.com", []],
    ["https://localhost:3000", []],
    ["www.", []],
    ["javascript:alert(1)", []],
    ["ftp://x.co", []],
  ])("%p", (input, expected) => {
    expect(links(input)).toEqual(expected.map((pair) => [...pair]));
  });
});

describe("linkSegments", () => {
  test("keeps the text between links with its offsets", () => {
    expect(linkSegments("docs at www.a.co, or https://b.co.")).toEqual([
      { kind: "text", start: 0, text: "docs at " },
      {
        kind: "link",
        href: "https://www.a.co",
        start: 8,
        text: "www.a.co",
      },
      { kind: "text", start: 16, text: ", or " },
      { kind: "link", href: "https://b.co", start: 21, text: "https://b.co" },
      { kind: "text", start: 33, text: "." },
    ]);
  });
});
