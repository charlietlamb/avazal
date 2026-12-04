import { expect, test } from "bun:test";
import { confirmOptedIn } from "./confirm/opt-in";
import { corpusNamed } from "./corpora";
import { type CorpusItem, worldOf } from "./corpus";
import { truthOf } from "./truth";
import { workItemReceipt } from "./work-item-receipts";
import { workItemScore } from "./work-item-score";

const thread = "slack:T/C/1";
const second = "slack:T/C/2";
const unlabeled = "slack:T/C/3";
const pr = "github:org/repo/pull/1";
const sibling = "github:org/repo/pull/2";
const otherPr = "github:org/repo/pull/3";
const missing = "github:org/repo/pull/4";
const shared = "github:org/repo/pull/5";
const ticket = "linear:ENG-1";

const item = (id: string, subjects: string[]): CorpusItem => ({
  id,
  subjects,
  split: "test",
  category: "sample",
  decoy: false,
  events: [],
  orgId: "org",
});

const truth = truthOf(
  {
    actors: [],
    links: [
      { from: thread, to: pr, workItem: "work-a", evidence: "example" },
      { from: thread, to: ticket, workItem: "work-a", evidence: "example" },
      {
        from: second,
        to: otherPr,
        workItem: "work-b",
        evidence: "example",
        rel: "refs",
      },
    ],
    workItems: [
      item("work-a", [thread, unlabeled, pr, sibling, ticket, shared]),
      item("work-b", [second, otherPr, shared]),
    ],
  },
  new Map()
);

test("scores exact directed targets separately from deduplicated exact item IDs", () => {
  const score = workItemScore(
    [
      { source: thread, target: pr, rel: "discusses" },
      { source: thread, target: pr, rel: "discusses" },
      { source: thread, target: sibling, rel: "discusses" },
      { source: thread, target: ticket, rel: "discusses" },
      { source: second, target: otherPr, rel: "discusses" },
      { source: pr, target: thread, rel: "discusses" },
      { source: thread, target: otherPr, rel: "touches" },
    ],
    truth
  );
  expect(score.exactDirectedEdges).toMatchObject({
    correct: 2,
    predicted: 4,
    labelled: 3,
  });
  expect(score.exactDirectedTargets).toMatchObject({
    correct: 3,
    predicted: 4,
    labelled: 3,
  });
  expect(score.exactWorkItems).toMatchObject({
    correct: 2,
    predicted: 2,
    labelled: 2,
  });
});

test("a source's membership alone is not a label; ambiguous and missing targets stay errors", () => {
  const score = workItemScore(
    [
      { source: unlabeled, target: pr, rel: "discusses" },
      { source: thread, target: missing, rel: "discusses" },
      { source: thread, target: shared, rel: "discusses" },
    ],
    truth
  );
  expect(score.exactWorkItems).toMatchObject({
    correct: 0,
    predicted: 3,
    unmapped: 1,
    ambiguous: 1,
  });
});

const openable = <T extends readonly [string, ...unknown[]]>(rows: T[]) =>
  rows.filter(([name]) => name !== "confirm-spent" || confirmOptedIn());

test.each(
  openable([
    ["confirm-spent", 530, 0, null],
    ["hard", 35, 0, null],
    ["avazal", 12, 12, 12],
  ] as const)
)("%s receipt reports only reconstructible metrics", async (name, correctItem, exactTargetOtherRelation, fullCorrect) => {
  const world = worldOf(await corpusNamed(name));
  const receipt = workItemReceipt(name, world.truth);
  expect(receipt.classes["thread→pr"]?.rescoredExactEdgeErrors).toMatchObject({
    correctItem,
    exactTargetOtherRelation,
  });
  expect(receipt.fullSuggestionMetrics?.exactWorkItems.correct ?? null).toBe(
    fullCorrect
  );
});

test.each(
  openable([
    ["confirm-spent", 964, 1326, 976, 1292, 34, 0.9554],
    ["hard", 132, 192, 133, 177, 14, 0.8551],
    ["avazal", 0, 14, 4, 4, 10, 0.104],
  ] as const)
)("%s reconstructs two-key counts and bounds deduplicated items", async (name, exactEdges, suggested, min, max, errors, lower) => {
  const receipt = workItemReceipt(name, worldOf(await corpusNamed(name)).truth);
  expect(receipt.rules.twoKey).toMatchObject({
    exactDirectedEdges: { correct: exactEdges, predicted: suggested },
    exactWorkItemBounds: {
      correct: { min, max },
      errors,
      precisionLower95: { min: lower },
    },
  });
});
