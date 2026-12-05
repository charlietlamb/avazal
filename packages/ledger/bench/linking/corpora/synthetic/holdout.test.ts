import { expect, test } from "bun:test";
import { findMentions, textFields } from "../../../../src/links/mentions";
import { worldOf } from "../../corpus";
import { isSlack } from "../../paired-context";
import { makeHoldoutScenarioCorpus } from "./holdout-scenarios";
import { makeRegressionCorpus } from "./regression";
import { makeScenarioCorpus, scenarioFamily } from "./scenarios";

const families = [
  "pronoun",
  "channel",
  "author",
  "handoff",
  "standup",
  "duplicate",
  "sibling",
  "revert",
  "deploy",
  "incident",
  "decoy",
  "id-control",
  "real",
];
const PRIVATE = /charlietlamb|@[\w.-]+\.\w+|github\.com\/(?!scenario-)/u;
const REAL_CATEGORY = /^real\/[0-9a-f]{12}$/u;
const build = () => {
  const holdout = makeHoldoutScenarioCorpus();
  return {
    holdout,
    regression: makeRegressionCorpus("holdout"),
    ...worldOf(holdout),
  };
};
let built: ReturnType<typeof build> | undefined;
const fixture = () => {
  built ??= build();
  return built;
};

test("holdout is deterministic and shares no organizations, actors or copy with inspected splits", () => {
  const { holdout, regression } = fixture();
  expect(Bun.deepEquals(holdout, makeHoldoutScenarioCorpus())).toBe(true);
  expect(Bun.deepEquals(regression, makeRegressionCorpus("holdout"))).toBe(
    true
  );
  const keys = (sets: readonly (typeof holdout)[]) =>
    new Set(
      sets.flatMap(({ events }) =>
        events.flatMap(({ orgId, input }) => [
          orgId,
          input.subject,
          input.idempotencyKey,
          ...(input.actor ? [input.actor] : []),
          ...(input.text ? [input.text] : []),
          ...(input.title && !isSlack(input) ? [input.title] : []),
        ])
      )
    );
  const inspected = keys(
    (["dev", "test"] as const).flatMap((split) => [
      makeScenarioCorpus(split),
      makeRegressionCorpus(split),
    ])
  );
  expect(keys([holdout, regression]).intersection(inspected).size).toBe(0);
});

test("holdout covers every family with isolated organizations", () => {
  const { holdout, regression, inputs } = fixture();
  const byCategory = Map.groupBy(holdout.workItems, ({ category }) => category);
  const byFamily = Map.groupBy(byCategory.keys(), scenarioFamily);
  expect([...byFamily.keys()].sort()).toEqual([...families].sort());
  for (const members of byFamily.values()) {
    expect(members.length).toBeGreaterThanOrEqual(3);
  }
  expect(
    byCategory.size + regression.workItems.length / 4
  ).toBeGreaterThanOrEqual(50);
  for (const members of byCategory.values()) {
    expect(new Set(members.map(({ orgId }) => orgId)).size).toBe(1);
  }
  expect(new Set(inputs.map(({ organizationId }) => organizationId)).size).toBe(
    byCategory.size
  );
  expect(regression.workItems.length).toBe(16);
});

test("holdout labels are directed, as-of and never point into decoys", () => {
  const { holdout, inputs, truth } = fixture();
  const at = new Map<string, string>();
  for (const { subject, occurredAt } of inputs) {
    if (!at.has(subject)) {
      at.set(subject, occurredAt);
    }
  }
  const dates = inputs.map(({ occurredAt }) => occurredAt);
  expect(Bun.deepEquals(dates, dates.toSorted())).toBe(true);
  for (const link of truth.links) {
    const item = truth.items.get(link.workItem);
    const source = inputs.find(({ subject }) => subject === link.fromSubject);
    expect(item?.decoy === false).toBe(true);
    expect(item?.subjects.includes(link.to) === true).toBe(true);
    expect(source?.data?.benchContextOnly === true).toBe(false);
    expect((at.get(link.to) ?? "") <= (source?.occurredAt ?? "")).toBe(true);
    expect(truth.edge(link.source, link.rel, link.to)).toBe(true);
    if (link.rel !== "touches") {
      expect(item?.subjects.includes(link.fromSubject) === true).toBe(true);
    }
  }
  const decoys = holdout.workItems.filter(({ decoy }) => decoy);
  expect(
    truth.links.some(({ fromSubject, to }) =>
      decoys.some(
        ({ subjects }) =>
          subjects.includes(fromSubject) || subjects.includes(to)
      )
    )
  ).toBe(false);
});

test("holdout focal messages are mostly identifier-free and include abstentions", () => {
  const { inputs, truth } = fixture();
  const focal = inputs.filter(
    (input) => isSlack(input) && input.data?.benchContextOnly !== true
  );
  const free = focal.filter(
    ({ title, text, data }) =>
      findMentions(textFields(title, text, data), false).length === 0
  );
  expect(focal.length).toBeGreaterThanOrEqual(50);
  expect(free.length / focal.length).toBeGreaterThanOrEqual(0.75);
  expect(focal.length - free.length).toBeGreaterThanOrEqual(5);
  const labelled = new Set(truth.links.map(({ fromSubject }) => fromSubject));
  expect(
    focal.filter(({ subject }) => !labelled.has(subject)).length
  ).toBeGreaterThanOrEqual(10);
});

test("real-derived chains carry hashed provenance and short excerpts only", () => {
  const { holdout, inputs } = fixture();
  const real = inputs.filter(({ organizationId }) =>
    holdout.workItems.some(
      ({ orgId, category }) =>
        orgId === organizationId && scenarioFamily(category) === "real"
    )
  );
  expect(real.length).toBeGreaterThan(0);
  for (const { text, title, url } of real) {
    expect((text ?? "").length).toBeLessThanOrEqual(280);
    expect(PRIVATE.test(`${title} ${text} ${url}`)).toBe(false);
  }
  for (const category of new Set(
    holdout.workItems
      .map(({ category }) => category)
      .filter((category) => scenarioFamily(category) === "real")
  )) {
    expect(REAL_CATEGORY.test(category)).toBe(true);
  }
});
