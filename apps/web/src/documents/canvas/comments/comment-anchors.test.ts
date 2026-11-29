import { describe, expect, test } from "bun:test";
import {
  anchorFor,
  anchorKey,
} from "@/documents/canvas/comments/comment-anchors";

const blocks = (texts: readonly string[]) =>
  texts.map((text, value) => ({ key: anchorKey(text), value }));

describe("canvas comment anchors", () => {
  test("matches Slack's root text to the rendered block, ignoring emoji codes and glyphs", () => {
    const rendered = blocks([
      "Goal",
      "Emoji🎉 and unicode 中文 العربية end.",
      "Next steps",
    ]);
    expect(
      anchorFor("Emoji:tada::shipit: and unicode 中文 العربية end.", rendered)
    ).toBe(1);
  });

  test("reads labelled links and drops mentions before falling back to the closest containing block", () => {
    const rendered = blocks([
      "Legal. Fine with everything except clause 7.2, per Re: Pilot contract redlines.",
      "Ping @Maya Chen about the retention wording for clause 7.2 today",
    ]);
    expect(
      anchorFor(
        "*Legal.* Fine with everything except clause 7.2, per <https://x.test|Re: Pilot contract redlines>.",
        rendered
      )
    ).toBe(0);
    expect(
      anchorFor(
        "<@U0MAYA> about the retention wording for clause 7.2 today",
        rendered
      )
    ).toBe(1);
  });

  test("leaves a thread unanchored when its section is gone or has no words", () => {
    const rendered = blocks(["Goal", "Next steps"]);
    expect(anchorFor("A paragraph someone deleted", rendered)).toBeUndefined();
    expect(anchorFor(":tada:", rendered)).toBeUndefined();
    expect(anchorFor("Go", blocks(["Goal"]))).toBeUndefined();
  });
});
