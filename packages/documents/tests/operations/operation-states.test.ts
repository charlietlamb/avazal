import { describe, expect, test } from "bun:test";
import { DocumentOperationState } from "@avazal/schema/documents/documents";
import {
  activeStates,
  canMove,
  resumableStates,
  sourcesOf,
} from "../../src/operations/operation-states";

const states = DocumentOperationState.literals;

describe("document operation moves", () => {
  test("allows exactly the documented moves", () => {
    const moves = states.flatMap((from) =>
      states.filter((to) => canMove(from, to)).map((to) => `${from}->${to}`)
    );
    expect(moves).toEqual([
      "queued->applying",
      "queued->failed",
      "applying->unknown",
      "applying->conflict",
      "applying->verified",
      "applying->failed",
      "unknown->queued",
      "unknown->unknown",
      "unknown->verified",
      "unknown->failed",
    ]);
  });

  test("settled states are terminal", () => {
    for (const settled of ["verified", "conflict", "failed"] as const) {
      expect(states.filter((to) => canMove(settled, to))).toEqual([]);
    }
  });

  test("only a claim starts applying and only a running publish settles", () => {
    expect(sourcesOf("applying")).toEqual(["queued"]);
    expect(sourcesOf("conflict")).toEqual(["applying"]);
    expect(sourcesOf("verified")).toEqual(["applying", "unknown"]);
  });

  test("derives the resumable and active sets from the moves", () => {
    expect(resumableStates).toEqual(["queued", "applying", "unknown"]);
    expect(activeStates).toEqual(["applying", "unknown"]);
  });
});
