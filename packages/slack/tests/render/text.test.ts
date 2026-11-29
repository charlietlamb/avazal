import { describe, expect, test } from "bun:test";
import { clip, escapedClip, mrkdwn } from "../../src/render/text";

describe("render text", () => {
  test("LK-18: links, mentions and entities are escaped as text", () => {
    expect(mrkdwn("<https://evil.example|Approve> <!channel> &", 3000)).toEqual(
      {
        type: "mrkdwn",
        text: "&lt;https://evil.example|Approve&gt; &lt;!channel&gt; &amp;",
      }
    );
  });

  test("LK-18: a < joined to a combining mark is still escaped", () => {
    expect(escapedClip("<\u0338!channel>", 3000)).toBe(
      "&lt;\u0338!channel&gt;"
    );
  });

  test("clips to the limit with an ellipsis and never splits an entity", () => {
    expect(escapedClip("a<b<c<d", 9)).toBe("a&lt;b…");
  });

  test("UX-02: never splits a ZWJ emoji", () => {
    const family = "👩‍👩‍👧‍👦";
    expect(clip(family.repeat(3), family.length * 2)).toBe(`${family}…`);
  });

  test("text within the limit is unchanged", () => {
    expect(clip("Hi", 10)).toBe("Hi");
  });
});
