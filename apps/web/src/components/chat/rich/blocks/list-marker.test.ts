import { describe, expect, test } from "bun:test";
import { parseMarkup } from "@/chat/composer/rich-text/markup";
import { listMarker } from "@/components/chat/rich/blocks/list-marker";

describe("listMarker", () => {
  test.each([
    ["1. item", "1."],
    ["  1. item", "a."],
    ["    1. item", "i."],
    ["    49. item", "xlix."],
    ["    3999. item", "mmmcmxcix."],
    ["    4000. item", "4000."],
    ["    1000000. item", "1000000."],
    ["  27. item", "aa."],
    ["  52. item", "az."],
    ["  53. item", "ba."],
  ])("renders pasted starting number %p like native list markers", (input, marker) => {
    const block = parseMarkup(input).blocks[0];
    if (block?._tag !== "List") {
      throw new Error("expected a list");
    }
    expect(listMarker(block, 0)).toBe(marker);
  });
});
