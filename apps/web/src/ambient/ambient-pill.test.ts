import { describe, expect, test } from "bun:test";
import type { RunState } from "@avazal/harnesses/schema/run-state";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { pillRun, runPhase, runResult } from "@/ambient/ambient-pill";

const run = (id: string, state: RunState, at = 0): RunView =>
  ({
    id: `arun_${id}`,
    state,
    title: `Run ${id}`,
    createdAt: new Date(at),
  }) as unknown as RunView;

describe("pillRun", () => {
  test("a message without trigger runs has no pill", () => {
    expect(pillRun([])).toBeNull();
  });

  test("the latest shown trigger run wins", () => {
    expect(
      pillRun([
        run("old", "failed", 1),
        run("new", "done", 2),
        run("gone", "cancelled", 3),
      ])?.id
    ).toBe(run("new", "done").id);
  });

  test("cancelled or undone runs show no pill", () => {
    expect(pillRun([run("c", "cancelled"), run("u", "undone")])).toBeNull();
  });
});

describe("runPhase", () => {
  test.each([
    ["queued", "running"],
    ["working", "running"],
    ["needs_input", "running"],
    ["review", "done"],
    ["done", "done"],
    ["failed", "failed"],
    ["cancelled", null],
    ["undone", null],
  ] as const)("%s → %s", (state, phase) => {
    expect(runPhase(state)).toBe(phase);
  });
});

describe("runResult", () => {
  const withParts = (parts: readonly unknown[]) =>
    ({ parts }) as unknown as Transcript;

  test("a pull request is the result", () => {
    expect(
      runResult(
        run("r", "done"),
        withParts([{ _tag: "PullRequest", number: 812 }])
      )
    ).toBe("PR #812");
  });

  test("without a pull request the run title is the result", () => {
    expect(runResult(run("r", "done"), undefined)).toBe("Run r");
    expect(runResult(run("r", "done"), withParts([]))).toBe("Run r");
  });
});
