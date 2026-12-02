import { expect, test } from "bun:test";
import { elapsed, stepVerb } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { groupRuns } from "@/agents/run-sections";

const run = (id: string, state: RunView["state"], minute: number) =>
  ({
    id,
    state,
    title: id,
    updatedAt: new Date(2026, 10, 12, 9, minute),
  }) as unknown as RunView;

test("groups active runs first and limits Recent to five without surfacing archived runs", () => {
  const sections = groupRuns([
    run("archived", "done", 19),
    run("undone", "undone", 18),
    run("older failure", "failed", 2),
    run("running", "working", 1),
    run("queued", "queued", 8),
    run("waiting", "needs_input", 3),
    run("cancelled", "cancelled", 4),
    run("review 1", "review", 5),
    run("recent failure", "failed", 6),
    run("review 2", "review", 7),
    run("review 3", "review", 9),
  ]);
  expect(
    sections.map(({ id, runs }) => [id, runs.map((item) => item.title)])
  ).toEqual([
    ["needs", ["waiting"]],
    ["running", ["queued", "running"]],
    [
      "recent",
      ["review 3", "review 2", "recent failure", "review 1", "cancelled"],
    ],
    ["history", ["archived", "undone", "older failure"]],
  ]);
});

test("filtering finds archived and older runs without promoting them into Recent", () => {
  const runs = [
    run("match archived", "done", 19),
    run("match old", "review", 1),
    ...Array.from({ length: 5 }, (_, i) => run(`fresh ${i}`, "review", i + 2)),
  ];
  const sections = groupRuns(runs, "match");
  expect(sections.map(({ id }) => id)).toEqual(["history"]);
  expect(sections[0]?.runs.map(({ title }) => title)).toEqual([
    "match archived",
    "match old",
  ]);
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
