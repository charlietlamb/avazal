import { describe, expect, test } from "bun:test";
import {
  EMOJI_HEADING_PX,
  emojiRows,
  headingAt,
  rowOfEmoji,
  sectionSizes,
} from "@/components/chat/emoji/emoji-picker-rows";

const names = (count: number, prefix: string) =>
  Array.from({ length: count }, (_, index) => `${prefix}${index}`);

const rows = emojiRows([
  { tab: "search", label: "Frequently used", names: names(3, "f") },
  { tab: "people", label: "Smileys & people", names: names(10, "p") },
]);

describe("emojiRows", () => {
  test("lays every section out as a heading then nine-wide rows", () => {
    expect(rows.map((row) => row.kind)).toEqual([
      "heading",
      "emoji",
      "heading",
      "emoji",
      "emoji",
    ]);
    expect(rows.map((row) => row.offset)).toEqual([0, 28, 61, 89, 122]);
    expect(rows[4]).toMatchObject({ start: 12, names: ["p9"] });
  });

  test("finds the sticky heading, the row of an emoji and section sizes", () => {
    expect(headingAt(rows, 0)).toMatchObject({ label: "Frequently used" });
    expect(headingAt(rows, 61 + EMOJI_HEADING_PX)).toMatchObject({
      tab: "people",
    });
    expect(rowOfEmoji(rows, 12)).toBe(4);
    expect(sectionSizes(rows)).toEqual([3, 10]);
  });
});
