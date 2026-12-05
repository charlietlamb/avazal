import { expect, test } from "bun:test";
import type { LinkDecision } from "./contract";
import {
  goldAsOf,
  goldOfWorld,
  healthyDecisions,
  runFiles,
  scoreEvent,
  unscoredRows,
} from "./event-score";
import { arenaTier } from "./tiers";

const items: Record<string, string> = {
  pr1: "w1",
  pr2: "w1",
  pr9: "w9",
  standup: "w1",
};
const itemsOf = (subject: string) =>
  new Set(items[subject] ? [items[subject]] : []);
const gold = [{ to: "pr1", rel: "implements", workItem: "w1" }];
const pick = (
  target: string,
  level: LinkDecision["level"] = "exact",
  relation: LinkDecision["relation"] = "implements"
): LinkDecision => ({ level, target, relation, confidence: 0.9, evidence: [] });

test("the gold exact edge is right under every measure", () => {
  expect(scoreEvent(gold, [pick("pr1")], itemsOf)).toEqual({
    legacy: true,
    d1: true,
    exactOnly: true,
  });
});

test("an exact pick of a sibling PR earns only legacy work-item credit", () => {
  expect(scoreEvent(gold, [pick("pr2")], itemsOf)).toEqual({
    legacy: true,
    d1: false,
    exactOnly: false,
  });
});

test("a work-level link to the gold item satisfies D1 but not exact-only", () => {
  expect(scoreEvent(gold, [pick("pr2", "work")], itemsOf)).toEqual({
    legacy: true,
    d1: true,
    exactOnly: false,
  });
});

test("an extra work-level link outside the gold item fails every measure", () => {
  const verdict = scoreEvent(gold, [pick("pr1"), pick("pr9", "work")], itemsOf);
  expect(verdict).toEqual({ legacy: false, d1: false, exactOnly: false });
});

test("a no-gold event is right only when nothing live is emitted", () => {
  expect(scoreEvent([], [], itemsOf).d1).toBe(true);
  expect(scoreEvent([], [{ ...pick("pr1"), abstain: true }], itemsOf).d1).toBe(
    true
  );
  expect(scoreEvent([], [pick("pr1")], itemsOf).d1).toBe(false);
});

test("the wrong relation on the gold target fails every measure", () => {
  const verdict = scoreEvent(
    gold,
    [pick("pr1", "exact", "discusses")],
    itemsOf
  );
  expect(verdict).toEqual({ legacy: false, d1: false, exactOnly: false });
});

const seen: Record<string, string> = {
  commit: "2026-01-01T00:00:00Z",
  standup: "2026-01-02T00:00:00Z",
  pr: "2026-01-03T00:00:00Z",
  ticket: "2026-01-04T00:00:00Z",
};
const firstSeen = (subject: string) => seen[subject];

test("a link whose target already exists stays with its source event", () => {
  const gold = goldAsOf(
    [{ from: "ticket", to: "pr", rel: "implements", workItem: "w1" }],
    firstSeen
  );
  expect(gold.of("ticket")).toEqual([
    { to: "pr", rel: "implements", workItem: "w1" },
  ]);
  expect(gold.of("pr")).toEqual([]);
});

test("a link to a target that doesn't exist yet moves to the later event, pointing back", () => {
  const gold = goldAsOf(
    [
      { from: "commit", to: "pr", rel: "implements", workItem: "w1" },
      { from: "standup", to: "ticket", rel: "discusses", workItem: "w1" },
    ],
    firstSeen
  );
  expect(gold.of("commit")).toEqual([]);
  expect(gold.of("standup")).toEqual([]);
  expect(gold.of("pr")).toEqual([
    { to: "commit", rel: "refs", workItem: "w1" },
  ]);
  expect(gold.of("ticket")).toEqual([
    { to: "standup", rel: "refs", workItem: "w1" },
  ]);
});

test("an event that lost its only link to re-attribution must now emit nothing", () => {
  const gold = goldAsOf(
    [{ from: "commit", to: "pr", rel: "implements", workItem: "w1" }],
    firstSeen
  );
  expect(scoreEvent(gold.of("commit"), [], itemsOf).d1).toBe(true);
  expect(scoreEvent(gold.of("commit"), [pick("pr1")], itemsOf).d1).toBe(false);
});

test("a link with an endpoint never seen stays with its source", () => {
  const gold = goldAsOf(
    [{ from: "commit", to: "ghost", rel: "refs", workItem: "w1" }],
    firstSeen
  );
  expect(gold.of("commit")).toHaveLength(1);
});

test("a moved link is scored with the link-back relation, not the inverted original", () => {
  const gold = goldAsOf(
    [{ from: "standup", to: "pr", rel: "discusses", workItem: "w1" }],
    firstSeen
  );
  const back = (relation: LinkDecision["relation"]) =>
    scoreEvent(gold.of("pr"), [pick("standup", "exact", relation)], itemsOf);
  expect(back("refs")).toEqual({ legacy: true, d1: true, exactOnly: true });
  expect(back("discusses")).toEqual({
    legacy: false,
    d1: false,
    exactOnly: false,
  });
});

test("containment flips with direction and an unmapped relation is rejected", () => {
  const moved = (rel: string) =>
    goldAsOf([{ from: "commit", to: "pr", rel, workItem: "w1" }], firstSeen)
      .moved;
  expect(moved("child_of")).toEqual([
    { from: "pr", to: "commit", rel: "contains", workItem: "w1" },
  ]);
  expect(() => moved("merged_as")).toThrow("no link-back relation");
});

test("relation names inherited from Object.prototype and production-only relations are rejected", () => {
  for (const rel of ["constructor", "toString", "__proto__", "ships"]) {
    expect(() =>
      goldAsOf([{ from: "commit", to: "pr", rel, workItem: "w1" }], firstSeen)
    ).toThrow("no link-back relation");
  }
});

test("L1 dev gold already holds the two late-PR links on the PRs, so none moves", async () => {
  const { world } = await arenaTier("L1", "dev");
  const { moved } = goldOfWorld(world.inputs, world.truth.links);
  expect(world.truth.links).toHaveLength(53);
  expect(moved).toEqual([]);
  expect(
    world.truth.links
      .filter(({ to }) => to.startsWith("slack:"))
      .map(({ fromSubject, rel, to }) => [fromSubject, rel, to])
  ).toEqual([
    [
      "github:scenario-7102/field-map/pull/48",
      "refs",
      "slack:T7102/C7102-field/1772496060.000000",
    ],
    [
      "github:scenario-7108/invites/pull/95",
      "refs",
      "slack:T7108/C7108-team-west/1773014520.000000",
    ],
  ]);
});

const rows = [
  { id: "a", decisions: [] },
  { id: "b", decisions: [pick("pr1")] },
];

test("a run whose rows are not exactly the focal set is rejected", () => {
  expect(healthyDecisions(rows, ["a", "b"]).size).toBe(2);
  for (const focalIds of [["a"], ["a", "b", "c"], ["a", "c"]]) {
    expect(() => healthyDecisions(rows, focalIds)).toThrow("focals");
  }
  expect(() => healthyDecisions([...rows, ...rows], ["a", "b"])).toThrow(
    "focals"
  );
});

test("a failed row or call is an error, never an abstention", () => {
  const healthy = healthyDecisions(
    [
      { id: "a", decisions: [], failure: "timeout" },
      { id: "b", decisions: [], failedCalls: 1 },
      { id: "c", decisions: [], failedCalls: 0 },
    ],
    ["a", "b", "c"]
  );
  expect([...healthy.keys()]).toEqual(["c"]);
  expect(scoreEvent([], healthy.get("c"), itemsOf).d1).toBe(true);
});

test("a repeat with no run file and a run with dropped rows are both reported", () => {
  const full = new Map([
    ["a", []],
    ["b", []],
  ]);
  const runs = new Map([
    [
      "baseline",
      new Map([
        [1, full],
        [2, new Map([["a", []]])],
      ]),
    ],
    ["listwise", new Map([[1, full]])],
  ]);
  expect(
    unscoredRows(runs, ["baseline", "listwise", "absent"], [1, 2], 2)
  ).toEqual([
    "baseline r2: 1",
    "listwise r2: no run file",
    "absent r1: no run file",
    "absent r2: no run file",
  ]);
});

const runFile = (arm: string, repeat: number, stamp = "a") =>
  `stepback.${arm}-L1-dev-live-r${repeat}-${stamp}.json`;

test("a repeat missing from every arm is still expected and reported", () => {
  const files = runFiles(
    [runFile("baseline", 1), runFile("baseline", 2), "notes.md"],
    3
  );
  expect([...(files.get("baseline") ?? [])]).toEqual([
    [1, runFile("baseline", 1)],
    [2, runFile("baseline", 2)],
  ]);
  const runs = new Map([["baseline", new Map([[1, new Map([["a", []]])]])]]);
  expect(unscoredRows(runs, ["baseline"], [1, 2, 3], 1)).toEqual([
    "baseline r2: no run file",
    "baseline r3: no run file",
  ]);
  expect(() => runFiles([runFile("baseline", 4)], 3)).toThrow("outside the 3");
});

test("a directory with no run files is rejected", () => {
  expect(() => runFiles([], 3)).toThrow("no L1/dev run files");
  expect(() => runFiles(["notes.md"], 3)).toThrow("no L1/dev run files");
});

test("two run files for one arm and repeat are rejected, naming both", () => {
  const pair = [runFile("baseline", 1, "a"), runFile("baseline", 1, "b")];
  expect(() => runFiles(pair, 3)).toThrow(
    `two run files for baseline r1: ${pair[0]} and ${pair[1]}`
  );
});

test("an all-failed run scores zero, even on no-gold events", () => {
  const focalIds = ["a", "b", "c"];
  const healthy = healthyDecisions(
    focalIds.map((id) => ({ id, decisions: [], failure: "aborted" })),
    focalIds
  );
  const verdicts = focalIds.map((id) =>
    scoreEvent([], healthy.get(id), itemsOf)
  );
  expect(
    verdicts.filter(({ legacy, d1, exactOnly }) => legacy || d1 || exactOnly)
  ).toEqual([]);
});
