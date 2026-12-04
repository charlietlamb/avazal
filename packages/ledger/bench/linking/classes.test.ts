import { describe, expect, test } from "bun:test";
import { type ClassDecision, type ClassRun, classReport } from "./classes";
import type { Truth } from "./truth";

const thread = "slack:T1/C1/1700000000.000001";
const pr1 = "github:acme/api/pull/1";
const pr2 = "github:acme/api/pull/2";

const truth: Truth = {
  actors: new Map(),
  items: new Map([
    [
      "w1",
      {
        id: "w1",
        orgId: "org",
        split: "test",
        category: "feature",
        decoy: false,
        events: [],
        subjects: [thread, pr1, pr2],
      },
    ],
  ]),
  itemsOf: () => new Set(["w1"]),
  links: [
    {
      from: thread,
      fromSubject: thread,
      to: pr1,
      rel: "discusses",
      evidence: "url",
      workItem: "w1",
    },
  ],
  sameItem: () => true,
  sameShared: () => false,
  shared: new Map(),
  splitOf: () => "test",
  touches: () => false,
};

const pick = (target: string): ClassDecision => ({
  source: thread,
  target,
  rel: "discusses",
  sourceKind: "thread",
  kind: "pr",
  chosen: true,
  final: 0.9,
  feature: 0.9,
  judge: 0.9,
  stage: "judged",
  unembedded: false,
});

const report = (run: Partial<ClassRun>) =>
  classReport({ calls: [], decisions: [], rows: [], ...run }, [], truth, "test")
    .classes["thread→pr"];

describe("exact-edge scoring", () => {
  test("a different PR in the same work item is not a hit", () => {
    const c = report({ decisions: [pick(pr2)] });
    expect(c?.links.recall).toBe(0);
    expect(c?.precision).toBe(0);
    expect(c?.sameWorkPrecision).toBe(1);
    expect(c?.keyPoints.map((point) => point.ok)).toEqual([false]);
  });

  test("a reverse trusted refs does not count for a forward discusses", () => {
    const c = report({
      rows: [
        {
          assertion: { from: pr1, to: thread, rel: "refs", tier: "extracted" },
        },
      ],
    });
    expect(c?.links.recall).toBe(0);
    expect(c?.links.endpointRecall).toBe(0);
  });

  test("the labelled edge is a hit", () => {
    const c = report({ decisions: [pick(pr1)] });
    expect(c?.links.recall).toBe(1);
    expect(c?.precision).toBe(1);
    expect(c?.keyPoints.map((point) => point.ok)).toEqual([true]);
  });
});
