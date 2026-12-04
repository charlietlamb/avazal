import { describe, expect, test } from "bun:test";
import { initials } from "./initials";

describe("initials", () => {
  test("a name gives its first letter", () => {
    expect(initials("Sam Patel")).toBe("S");
    expect(initials("maya")).toBe("M");
  });

  test("a blank name falls back to the address", () => {
    expect(initials("  ", "dan@example.com")).toBe("D");
  });

  test("letters outside the basic plane stay whole", () => {
    expect(initials("𐐀lfa")).toBe("𐐀");
  });

  test("emoji and accented letters are never split in half", () => {
    expect(initials("👩‍💻 Dev")).toBe("👩‍💻");
    expect(initials("ñúñez")).toBe("Ñ");
  });
});
