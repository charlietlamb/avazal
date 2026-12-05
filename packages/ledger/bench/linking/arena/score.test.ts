import { expect, test } from "bun:test";
import { pairedSuite } from "../paired-suite";
import type { LinkDecision } from "./contract";
import { type ArenaRow, scoreArena } from "./score";

const { world, messages } = pairedSuite("dev");
const family = () => "scenario";
const goldOf = (subject: string) =>
  world.truth.links.filter(({ fromSubject }) => fromSubject === subject);
const linked = messages.find((focal) => goldOf(focal.subject).length > 0);
const control = messages.find((focal) => goldOf(focal.subject).length === 0);
if (!(linked && control)) {
  throw new Error("dev split needs a linked focal and a negative control");
}
const row = (
  focal: ArenaRow["focal"],
  decisions: readonly LinkDecision[],
  failure?: string
): ArenaRow => ({
  focal,
  decisions,
  calls: [],
  failedCalls: failure ? 1 : 0,
  ms: 1,
  ...(failure ? { failure } : {}),
});

test("a failed row is a failure, never an abstention, recall miss or pick", () => {
  const score = scoreArena(world, family, [row(control, [], "boom")]);
  expect(score.failed).toBe(1);
  expect(score.scored).toBe(0);
  expect(score.failedCalls).toBe(1);
  expect(score.slices.all?.failed).toBe(1);
  expect(score.slices.all?.exact).toMatchObject({
    failed: 1,
    picks: 0,
    gold: 0,
    negativeControls: 0,
  });
  expect(score.workGold).toContain("work gold");
  expect(score.alternates).toContain("acceptable alternates v2");
  const clean = scoreArena(world, family, [
    row(control, []),
    row(linked, [], "boom"),
  ]);
  expect(clean.slices.all?.exact.abstainAccuracy).toBe(1);
  expect(clean.slices.all?.exact.gold).toBe(0);
});

test("work picks that alias one work item count once against work-item gold", () => {
  const [gold] = goldOf(linked.subject);
  if (!gold) {
    throw new Error("no gold");
  }
  const sameItem = world.truth.links.filter(
    ({ workItem, to }) => workItem === gold.workItem && to !== gold.to
  );
  const pick = (target: string): LinkDecision => ({
    level: "work",
    target,
    relation: gold.rel,
    confidence: 0.9,
    evidence: [],
  });
  const decisions = [
    pick(gold.to),
    ...sameItem.slice(0, 2).map(({ to }) => pick(to)),
  ];
  const work = scoreArena(world, family, [row(linked, decisions)]).slices.all
    ?.work;
  const items = new Set(goldOf(linked.subject).map(({ workItem }) => workItem));
  expect(work?.picks).toBe(1);
  expect(work?.gold).toBe(items.size);
  expect(work?.precision).toBe(1);
});

test("exact picks are not counted as explicit work picks", () => {
  const [gold] = goldOf(linked.subject);
  if (!gold) {
    throw new Error("no gold");
  }
  const levels = scoreArena(world, family, [
    row(linked, [
      {
        level: "exact",
        target: gold.to,
        relation: gold.rel,
        confidence: 0.9,
        evidence: [],
      },
    ]),
  ]).slices.all;
  expect(levels?.work.picks).toBe(0);
  expect(levels?.exact.picks).toBe(1);
  expect(levels?.workFromExact.picks).toBe(1);
});
