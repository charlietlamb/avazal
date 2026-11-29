import { describe, expect, test } from "bun:test";
import {
  linkTarget,
  markdownLink,
  splitLinks,
  typedLink,
} from "@/chat/composer/rich-text/links";

describe("linkTarget", () => {
  test.each<[string, string | null]>([
    ["useautumn.com", "https://useautumn.com"],
    ["https://useautumn.com/docs", "https://useautumn.com/docs"],
    ["hello", null],
    ["use autumn.com", null],
  ])("%p", (input, expected) => {
    expect(linkTarget(input)).toBe(expected);
  });
});

describe("typedLink", () => {
  test("links a url once a space follows it", () => {
    expect(typedLink("see www.useautumn.com ")).toEqual({
      start: 4,
      end: 21,
      text: "www.useautumn.com",
      url: "https://www.useautumn.com",
    });
  });

  test("leaves trailing punctuation outside the link", () => {
    expect(typedLink("go to https://a.co/x. ")).toEqual({
      start: 6,
      end: 20,
      text: "https://a.co/x",
      url: "https://a.co/x",
    });
  });

  test("keeps balanced brackets inside the link, like rendered links", () => {
    expect(
      typedLink("read https://en.wikipedia.org/wiki/Go_(game). ")?.url
    ).toBe("https://en.wikipedia.org/wiki/Go_(game)");
    expect(typedLink("(see https://a.co/x) ")?.url).toBe("https://a.co/x");
  });

  test("ignores plain words", () => {
    expect(typedLink("hello there ")).toBeNull();
  });
});

describe("markdownLink", () => {
  test("turns [text](url) into a link", () => {
    expect(markdownLink("say [hi](www.google.com)")).toEqual({
      start: 4,
      end: 24,
      text: "hi",
      url: "https://www.google.com",
    });
  });

  test("ignores targets that are not links", () => {
    expect(markdownLink("[hi](there)")).toBeNull();
  });
});

describe("splitLinks", () => {
  test("splits bare urls out of text", () => {
    expect(splitLinks("docs at www.a.co, or https://b.co.")).toEqual([
      { _tag: "Text", text: "docs at " },
      { _tag: "Link", text: "www.a.co", url: "https://www.a.co" },
      { _tag: "Text", text: ", or " },
      { _tag: "Link", text: "https://b.co", url: "https://b.co" },
      { _tag: "Text", text: "." },
    ]);
  });
});
