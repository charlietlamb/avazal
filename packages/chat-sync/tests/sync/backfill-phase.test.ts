import { describe, expect, test } from "bun:test";
import { backfillPhaseOf } from "../../src/domain/backfill-phase";

const at = new Date("2026-01-01T00:00:00Z");

describe("backfill phase", () => {
  test("a conversation nobody has paged is fresh", () => {
    expect(
      backfillPhaseOf({
        claimedElsewhere: false,
        completedAt: null,
        progressAt: null,
      })
    ).toBe("fresh");
  });

  test("a conversation with progress and no completion is partial", () => {
    expect(
      backfillPhaseOf({
        claimedElsewhere: false,
        completedAt: null,
        progressAt: at,
      })
    ).toBe("partial");
  });

  test("a live claim by another account wins over progress", () => {
    expect(
      backfillPhaseOf({
        claimedElsewhere: true,
        completedAt: null,
        progressAt: at,
      })
    ).toBe("claimed");
  });

  test("completion wins over any claim", () => {
    expect(
      backfillPhaseOf({
        claimedElsewhere: true,
        completedAt: at,
        progressAt: at,
      })
    ).toBe("complete");
  });
});
