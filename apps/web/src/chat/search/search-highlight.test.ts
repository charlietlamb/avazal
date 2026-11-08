import { describe, expect, test } from "bun:test";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import {
  highlightSegments,
  queryTerms,
  searchInlines,
} from "@/chat/search/search-highlight";

describe("queryTerms", () => {
  test("splits on whitespace, lowercases, dedupes and puts longer terms first", () => {
    expect(queryTerms("  Refund   northwind REFUND ")).toEqual([
      "northwind",
      "refund",
    ]);
  });

  test("strips surrounding quotes and drops empty terms", () => {
    expect(queryTerms('"refund" ""')).toEqual(["refund"]);
  });
});

describe("highlightSegments", () => {
  test("marks every query term case-insensitively", () => {
    expect(
      highlightSegments(
        "Filed the Refund for Northwind, double charge.",
        queryTerms("refund northwind")
      )
    ).toEqual([
      { text: "Filed the ", hit: false },
      { text: "Refund", hit: true },
      { text: " for ", hit: false },
      { text: "Northwind", hit: true },
      { text: ", double charge.", hit: false },
    ]);
  });

  test("only matches at the start of a word", () => {
    expect(highlightSegments("refund fun", queryTerms("fun"))).toEqual([
      { text: "refund ", hit: false },
      { text: "fun", hit: true },
    ]);
  });

  test("treats regex characters in the query as plain text", () => {
    expect(
      highlightSegments("cost (a+b) or ab", queryTerms("(a+b) .*"))
    ).toEqual([
      { text: "cost ", hit: false },
      { text: "(a+b)", hit: true },
      { text: " or ab", hit: false },
    ]);
  });

  test("prefers the longest term at a position", () => {
    expect(highlightSegments("refunds", queryTerms("ref refunds"))).toEqual([
      { text: "refunds", hit: true },
    ]);
  });

  test("returns the text untouched without terms", () => {
    expect(highlightSegments("hello", [])).toEqual([
      { text: "hello", hit: false },
    ]);
  });
});

describe("searchInlines", () => {
  test("flattens blocks and list items into one spaced line", () => {
    const content: RichText = {
      blocks: [
        { _tag: "Section", inlines: [{ _tag: "Text", text: "Steps" }] },
        {
          _tag: "List",
          style: "bullet",
          indent: 0,
          items: [
            [{ _tag: "Text", text: "one" }],
            [{ _tag: "Text", text: "two" }],
          ],
        },
      ],
    };
    expect(searchInlines(content)).toEqual([
      { _tag: "Text", text: "Steps" },
      { _tag: "Text", text: " " },
      { _tag: "Text", text: "one" },
      { _tag: "Text", text: " " },
      { _tag: "Text", text: "two" },
    ]);
  });
});
