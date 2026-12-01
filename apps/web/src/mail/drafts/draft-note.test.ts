import { describe, expect, test } from "bun:test";
import { gapsNote } from "@/mail/drafts/draft-note";

describe("gaps note", () => {
  test("names how many gaps remain", () => {
    expect(gapsNote(0)).toBeNull();
    expect(gapsNote(1)).toBe("1 gap to fill");
    expect(gapsNote(3)).toBe("3 gaps to fill");
  });
});
