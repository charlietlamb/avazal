import { describe, expect, test } from "bun:test";
import { awaitSecondKey, prefixFor } from "@/keyboard/key-sequence";

describe("key sequences", () => {
  test("every handler of one key press sees the same pending prefix", () => {
    expect(prefixFor(new Event("keydown"), 0)).toBeUndefined();
    awaitSecondKey("g", 0);
    const second = new Event("keydown");
    expect([prefixFor(second, 500), prefixFor(second, 500)]).toEqual([
      "g",
      "g",
    ]);
    expect(prefixFor(new Event("keydown"), 600)).toBeUndefined();
  });

  test("a prefix expires after a second", () => {
    awaitSecondKey("g", 0);
    expect(prefixFor(new Event("keydown"), 1000)).toBeUndefined();
  });
});
