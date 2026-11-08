import { describe, expect, test } from "bun:test";
import { initials } from "./initials";

describe("initials", () => {
  test("two words give two letters by default", () => {
    expect(initials("Sam Patel")).toBe("SP");
  });

  test("small avatars ask for one letter", () => {
    expect(initials("Sam Patel", "", 1)).toBe("S");
  });

  test("a single word gives its first letters", () => {
    expect(initials("maya")).toBe("MA");
    expect(initials("maya", "", 1)).toBe("M");
  });

  test("a blank name falls back to the address", () => {
    expect(initials("  ", "dan@example.com", 1)).toBe("D");
    expect(initials("", "dan@example.com")).toBe("DA");
  });

  test("letters outside the basic plane stay whole", () => {
    expect(initials("𐐀lfa", "", 1)).toBe("𐐀");
  });

  test("emoji and accented letters are never split in half", () => {
    expect(initials("Zoë 🦊 Ñúñez")).toBe("Z🦊");
    expect(initials("👩‍💻 Dev")).toBe("👩‍💻D");
    expect(initials("Ñúñez")).toBe("ÑÚ");
  });
});
