import { expect, test } from "bun:test";
import { elapsed, stepVerb } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { groupRuns, shownRuns } from "@/agents/run-sections";

const run = (id: string, state: RunView["state"], minute: number) =>
  ({
    id,
    state,
    updatedAt: new Date(2026, 10, 12, 9, minute),
  }) as unknown as RunView;

test("groups runs by state in board order, newest first, hiding archived runs and empty sections", () => {
  const sections = groupRuns([
    run("arun_a", "done", 1),
    run("arun_b", "working", 2),
    run("arun_c", "queued", 5),
    run("arun_d", "needs_input", 3),
    run("arun_e", "review", 4),
  ]);
  expect(sections.map((section) => section.id)).toEqual([
    "needs",
    "running",
    "idle",
  ]);
  expect(sections[1]?.runs.map((r) => String(r.id))).toEqual([
    "arun_c",
    "arun_b",
  ]);
});

const many = (state: RunView["state"]) =>
  groupRuns(
    Array.from({ length: 8 }, (_, minute) =>
      run(`arun_${minute}`, state, minute)
    )
  )[0] ?? { id: "idle" as const, label: "", runs: [] };

test("Idle shows its newest five until expanded or the open run is further down", () => {
  const idle = many("review");
  expect(shownRuns(idle, null, false)).toHaveLength(5);
  expect(shownRuns(idle, null, true)).toHaveLength(8);
  expect(shownRuns(idle, idle.runs[6]?.id ?? null, false)).toHaveLength(8);
  expect(shownRuns(many("failed"), null, false)).toHaveLength(8);
});

test("formats elapsed time", () => {
  const start = new Date(2026, 10, 12, 9, 0, 0);
  expect(elapsed(start, new Date(2026, 10, 12, 9, 0, 6))).toBe("6s");
  expect(elapsed(start, new Date(2026, 10, 12, 9, 4, 0))).toBe("4m");
  expect(elapsed(start, new Date(2026, 10, 12, 10, 5, 0))).toBe("1h 5m");
});

test("a step reads in the present while it runs and in the past after", () => {
  const step = {
    detail: null,
    id: "s1",
    kind: "run",
    output: "",
    risk: null,
    summary: null,
    title: "ls",
    undo: null,
    undoneBy: null,
  } as const;
  expect(stepVerb({ ...step, outcome: "running" })).toBe("Running");
  expect(stepVerb({ ...step, outcome: "ok" })).toBe("Ran");
});
