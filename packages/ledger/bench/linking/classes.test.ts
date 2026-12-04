import { describe, expect, test } from "bun:test";
import { type ClassDecision, type ClassRun, classReport } from "./classes";
import { devLabels } from "./fit";
import { truthOf } from "./truth";

const thread = "slack:T1/C1/1700000000.000001";
const pr1 = "github:acme/api/pull/1";
const pr2 = "github:acme/api/pull/2";

const truth = truthOf(
  {
    actors: [],
    workItems: [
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
    links: [
      {
        from: thread,
        to: pr1,
        rel: "discusses",
        evidence: "url",
        workItem: "w1",
      },
      {
        from: pr2,
        to: pr1,
        rel: "refs",
        evidence: "stacked on",
        workItem: "w1",
      },
    ],
  },
  new Map()
);

const pick = (
  target: string,
  rel: ClassDecision["rel"] = "discusses"
): ClassDecision => ({
  source: thread,
  target,
  rel,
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

  test("the right pair with another relation is not a hit", () => {
    const c = report({ decisions: [pick(pr1, "touches")] });
    expect(c?.links.recall).toBe(0);
    expect(c?.links.endpointRecall).toBe(1);
  });

  test("a stored refs label is kept, not replaced by the class relation", () => {
    expect(truth.edge(pr2, "refs", pr1)).toBe(true);
    expect(truth.edge(pr2, "implements", pr1)).toBe(false);
    expect(truth.edge(pr2, "discusses", pr1)).toBe(false);
  });

  test("dev fit labels need the exact direction and relation", () => {
    const at = (source: string, rel: ClassDecision["rel"], target: string) => ({
      source,
      rel,
      target,
    });
    const dev = truthOf(
      {
        actors: [],
        workItems: [
          {
            id: "w1",
            orgId: "org",
            split: "dev",
            category: "feature",
            decoy: false,
            events: [],
            subjects: [thread, pr1, pr2],
          },
        ],
        links: [
          {
            from: thread,
            to: pr1,
            rel: "discusses",
            evidence: "url",
            workItem: "w1",
          },
        ],
      },
      new Map()
    );
    expect(
      devLabels(dev, [
        at(thread, "discusses", pr1),
        at(pr1, "discusses", thread),
        at(thread, "touches", pr1),
        at(thread, "discusses", pr2),
      ]).map((d) => d.label)
    ).toEqual([true, false, false, false]);
  });

  test("the labelled edge is a hit", () => {
    const c = report({ decisions: [pick(pr1)] });
    expect(c?.links.recall).toBe(1);
    expect(c?.precision).toBe(1);
    expect(c?.keyPoints.map((point) => point.ok)).toEqual([true]);
  });
});
