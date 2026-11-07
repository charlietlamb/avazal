import { describe, expect, test } from "bun:test";
import { DraftStatusTag } from "@avazal/schema/mail/ai";
import {
  canMoveDraft,
  draftSourcesOf,
} from "../../src/domain/drafts/draft-moves";

const moves = DraftStatusTag.literals.flatMap((from) =>
  DraftStatusTag.literals
    .filter((to) => canMoveDraft(from, to))
    .map((to) => `${from}->${to}`)
);

describe("draft moves", () => {
  test("Sent is terminal", () => {
    expect(moves.filter((move) => move.startsWith("Sent->"))).toEqual([]);
  });

  test("only an open draft can go stale, be kept or be superseded", () => {
    expect(draftSourcesOf("Stale")).toEqual(["Ready", "Stale"]);
    expect(draftSourcesOf("Ready")).toEqual(["Stale"]);
    expect(draftSourcesOf("Superseded")).toEqual(["Ready", "Stale"]);
  });

  test("a discarded or superseded draft never reopens", () => {
    for (const closed of ["Discarded", "Superseded"] as const) {
      expect(moves.filter((move) => move.startsWith(`${closed}->`))).toEqual([
        `${closed}->Sent`,
      ]);
    }
  });

  test("anything not yet sent can be recorded as sent", () => {
    expect(draftSourcesOf("Sent")).toEqual(
      DraftStatusTag.literals.filter((tag) => tag !== "Sent")
    );
  });

  test("failed drafts can only be discarded", () => {
    expect(draftSourcesOf("Discarded")).toEqual(["Ready", "Stale", "Failed"]);
  });
});
