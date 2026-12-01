import { describe, expect, test } from "bun:test";
import { gapsNote } from "@/mail/drafts/draft-note";

describe("gaps note", () => {
  test("names how many gaps remain", () => {
    expect(gapsNote(0, false)).toBeNull();
    expect(gapsNote(1, false)).toBe("1 gap left · Tab");
    expect(gapsNote(3, false)).toBe("3 gaps left · Tab");
    expect(gapsNote(1, true)).toBe("1 gap to fill");
  });
});
