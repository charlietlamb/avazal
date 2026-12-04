import { expect, test } from "bun:test";
import { FIXTURE_AS_OF, orgId } from "../fixture-event";
import { DAY } from "../fixture-topics";
import { makeHardSet } from "./hard-set";

const set = makeHardSet();
const real = set.workItems.filter(({ decoy }) => !decoy);
const decoys = set.workItems.filter(({ decoy }) => decoy);
const byId = new Map(set.workItems.map((item) => [item.id, item]));
const countOf = (items: readonly unknown[]) => items.length;

test("keys are unique, prefixed and every event carries no refs", () => {
  const keys = new Set(set.events.map(({ input }) => input.idempotencyKey));
  expect(keys.size).toBe(set.events.length);
  expect(
    set.events.every(({ input }) => input.idempotencyKey.startsWith("hard-"))
  ).toBe(true);
  expect(set.events.every(({ input }) => input.refs.length === 0)).toBe(true);
});

test("every non-shared event is in exactly one work item and no subject is shared between items", () => {
  const owners = new Map<string, string>();
  const subjectOwners = new Map<string, Set<string>>();
  for (const item of set.workItems) {
    for (const key of item.events) {
      expect(owners.has(key)).toBe(false);
      owners.set(key, item.id);
    }
    for (const subject of item.subjects) {
      subjectOwners.set(
        subject,
        (subjectOwners.get(subject) ?? new Set()).add(item.id)
      );
    }
  }
  const sharedEvents = set.shared.flatMap(({ events }) => events);
  expect(owners.size + sharedEvents.length).toBe(set.events.length);
  expect(sharedEvents.some((key) => owners.has(key))).toBe(false);
  expect([...subjectOwners.values()].every((ids) => ids.size === 1)).toBe(true);
  const subjectOf = new Map(
    set.events.map(({ input }) => [input.idempotencyKey, input.subject])
  );
  for (const item of set.workItems) {
    const expected = new Set(
      item.events.map((key) => subjectOf.get(key) as string)
    );
    expect(new Set(item.subjects)).toEqual(expected);
  }
});

test("links start at an event of their work item and end at one of its subjects", () => {
  expect(set.links.length).toBeGreaterThan(500);
  for (const { workItem, from, to } of set.links) {
    const item = byId.get(workItem);
    expect(item?.events).toContain(from);
    expect(item?.subjects).toContain(to);
  }
});

test("real work items split evenly, spread across orgs and over the last 60 days", () => {
  const count = (split: string) =>
    countOf(real.filter((item) => item.split === split));
  expect(count("dev")).toBeWithin(190, 211);
  expect(Math.abs(count("dev") - count("test"))).toBeLessThanOrEqual(2);
  expect(count("showcase")).toBe(1);
  const hot = countOf(real.filter((item) => item.orgId === orgId(0)));
  expect(hot / real.length).toBeWithin(0.6, 0.8);
  expect(new Set(real.map((item) => item.orgId)).size).toBe(10);
  const earliest = Date.parse(FIXTURE_AS_OF) - 60 * DAY;
  const times = set.events.map(({ input }) => Date.parse(input.occurredAt));
  expect(Math.min(...times)).toBeGreaterThan(earliest);
  expect(Math.max(...times)).toBeLessThanOrEqual(Date.parse(FIXTURE_AS_OF));
});

test("work items overlap in time inside the hot org", () => {
  const times = new Map(
    set.events.map(({ input }) => [
      input.idempotencyKey,
      Date.parse(input.occurredAt),
    ])
  );
  const spans = real
    .filter((item) => item.orgId === orgId(0))
    .map((item) => {
      const stamps = item.events.map((key) => times.get(key) as number);
      return [Math.min(...stamps), Math.max(...stamps)] as const;
    });
  const overlaps = spans.map(
    ([start, end]) =>
      countOf(spans.filter(([from, to]) => from < end && to > start)) - 1
  );
  expect(
    overlaps.reduce((sum, value) => sum + value, 0) / spans.length
  ).toBeGreaterThan(8);
});

test("decoys cover every kind and point at a real lookalike in the same split", () => {
  const kinds = new Set(decoys.map((item) => item.decoyKind));
  expect(kinds).toEqual(
    new Set(["pr-number", "ticket-wording", "thread-topic", "hedged-mention"])
  );
  expect(decoys.length / real.length).toBeWithin(0.4, 0.7);
  for (const decoy of decoys) {
    const target = byId.get(decoy.lookalikeOf as string);
    expect(target?.decoy).toBe(false);
    expect(target?.split).toBe(decoy.split);
    expect(target?.orgId).toBe(decoy.orgId);
  }
  const hedged = new Set(
    decoys
      .filter((item) => item.decoyKind === "hedged-mention")
      .map((item) => item.id)
  );
  expect(set.links.some(({ workItem }) => hedged.has(workItem))).toBe(false);
});

test("category mix keeps about five percent of items without evidence", () => {
  const share =
    countOf(real.filter((item) => item.category === "no-evidence")) /
    real.length;
  expect(share).toBeWithin(0.04, 0.06);
  expect(new Set(real.map((item) => item.category)).size).toBe(7);
  expect(new Set(set.links.map((link) => link.evidence)).size).toBe(9);
});

test("the showcase work item exists and generation is deterministic", () => {
  expect(byId.get("hard-showcase")?.split).toBe("showcase");
  expect(makeHardSet()).toEqual(set);
  expect(
    countOf(
      makeHardSet({ workItems: 20 }).workItems.filter((item) => !item.decoy)
    )
  ).toBe(21);
});
