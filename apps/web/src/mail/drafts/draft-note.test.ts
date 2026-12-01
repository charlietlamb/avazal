import { describe, expect, test } from "bun:test";
import { gapsNote } from "@/mail/drafts/draft-note";

describe("gaps note", () => {
  test("names the gaps to fill at rest and how to walk them while composing", () => {
    expect(gapsNote({ composing: false, gaps: 0, stale: false })).toBeNull();
    expect(gapsNote({ composing: false, gaps: 1, stale: false })).toBe(
      "1 gap to fill"
    );
    expect(gapsNote({ composing: true, gaps: 1, stale: false })).toBe(
      "1 gap left · Tab"
    );
    expect(gapsNote({ composing: true, gaps: 3, stale: false })).toBe(
      "3 gaps left · Tab"
    );
  });

  test("an out-of-date draft shows no gap label", () => {
    expect(gapsNote({ composing: false, gaps: 1, stale: true })).toBeNull();
  });
});
