import { expect, test } from "bun:test";
import { findMentions, textFields } from "../../../../src/links/mentions";
import { subjectKind } from "../../../../src/links/subject-kind";
import { worldOf } from "../../corpus";
import { makeScenarioCorpus } from "./scenarios";

const dev = makeScenarioCorpus("dev");
const heldOut = makeScenarioCorpus("test");

test("scenario splits are deterministic and share categories, not organizations or narrative copy", () => {
  expect(dev).toEqual(makeScenarioCorpus("dev"));
  expect(heldOut).toEqual(makeScenarioCorpus("test"));
  const categories = (set: typeof dev) =>
    Map.groupBy(set.workItems, (item) => item.category);
  const devCategories = categories(dev);
  expect(devCategories.size).toBe(14);
  expect([...devCategories.keys()].sort()).toEqual(
    [...categories(heldOut).keys()].sort()
  );
  const keys = (set: typeof dev) =>
    new Set(
      set.events.flatMap(({ input, orgId, sourceId }) => [
        orgId,
        sourceId,
        input.idempotencyKey,
        input.subject,
        ...(input.actor ? [input.actor] : []),
        ...(input.text ? [input.text] : []),
      ])
    );
  expect(keys(dev).intersection(keys(heldOut)).size).toBe(0);
});

for (const set of [dev, heldOut]) {
  const { inputs, truth } = worldOf(set);
  const items = (category: string) =>
    set.workItems.filter((item) => item.category === category);
  const gold = (category: string) =>
    truth.links.filter((link) =>
      items(category).some((item) => item.id === link.workItem)
    );

  test(`${set.name} has isolated organizations and complete directed labels`, () => {
    const groups = Map.groupBy(set.workItems, (item) => item.category);
    const bySubject = new Map(inputs.map((input) => [input.subject, input]));
    const dates = inputs.map((input) => input.occurredAt);
    expect(dates).toEqual(dates.toSorted());
    expect(
      new Set(set.events.map(({ input }) => input.idempotencyKey)).size
    ).toBe(inputs.length);
    expect(
      new Set(inputs.map(({ organizationId }) => organizationId)).size
    ).toBe(groups.size);
    for (const [category, members] of groups) {
      expect(new Set(members.map(({ orgId }) => orgId)).size).toBe(1);
      expect(gold(category).length).toBeGreaterThan(0);
    }
    for (const input of inputs) {
      expect(["message", "pr", "ticket"]).toContain(subjectKind(input.subject));
      expect(truth.splitOf(input.subject)).toBe(set === dev ? "dev" : "test");
    }
    for (const link of truth.links) {
      const item = truth.items.get(link.workItem);
      expect(item?.decoy).toBe(false);
      expect(item?.subjects).toContain(link.to);
      expect(bySubject.get(link.fromSubject)?.organizationId).toBe(item?.orgId);
      expect(bySubject.get(link.to)?.organizationId).toBe(item?.orgId);
      expect(bySubject.get(link.fromSubject)?.data?.benchContextOnly).not.toBe(
        true
      );
      expect(truth.edge(link.source, link.rel, link.to)).toBe(true);
      expect(truth.edge(link.to, link.rel, link.source)).toBe(false);
      if (link.rel === "touches") {
        expect(truth.shared.get(link.source)?.items).toContain(item?.id);
        expect(truth.sameItem(link.source, link.to)).toBe(false);
      } else if (
        item?.category === "follow-up-duplicate" &&
        link.rel === "refs" &&
        subjectKind(link.source) === "ticket" &&
        !truth.sameItem(link.source, link.to)
      ) {
        expect(truth.itemsOf(link.source).size).toBe(1);
      } else {
        expect(item?.subjects).toContain(link.fromSubject);
      }
    }
  });

  test(`${set.name} distinguishes missing integrations, bare numbers, and implicit discussion`, () => {
    const unresolved = items("fixes-no-linear").find(
      ({ decoyKind }) => decoyKind === "unresolved-linear-key"
    );
    const orgInputs = inputs.filter(
      ({ organizationId }) => organizationId === unresolved?.orgId
    );
    expect(orgInputs.some(({ subject }) => subject.startsWith("linear:"))).toBe(
      false
    );
    expect(
      orgInputs.find(({ subject }) => unresolved?.subjects.includes(subject))
        ?.text
    ).toContain("Fixes ENG-12");
    expect(
      gold("fixes-no-linear").some(({ to }) => subjectKind(to) === "pr")
    ).toBe(true);
    const bare = gold("bare-number")[0];
    expect(bare?.to.endsWith("/pull/12")).toBe(true);
    expect(
      inputs.find(({ subject }) => subject === bare?.fromSubject)?.text
    ).toContain("#12");
    expect(
      items("bare-number")
        .find(({ decoyKind }) => decoyKind === "same-number")
        ?.subjects[0]?.endsWith("/pull/12")
    ).toBe(true);
    const [discussion] = gold("unmentioned-pr");
    for (const input of inputs.filter(
      ({ subject }) =>
        subject.startsWith("slack:") &&
        truth.sameItem(subject, discussion?.fromSubject ?? "")
    )) {
      expect(
        findMentions(textFields(input.title, input.text, input.data), false)
      ).toEqual([]);
    }
  });

  test(`${set.name} keeps wrong siblings and shared context out of exact work edges`, () => {
    const discussion = gold("sibling-pr-trap").find(
      ({ rel }) => rel === "discusses"
    );
    const sibling = gold("sibling-pr-trap").find(
      ({ rel, source }) => rel === "implements" && source !== discussion?.to
    );
    expect(discussion).toBeDefined();
    expect(sibling).toBeDefined();
    expect(
      truth.sameItem(discussion?.source ?? "", sibling?.source ?? "")
    ).toBe(true);
    expect(
      truth.edge(discussion?.source ?? "", "discusses", sibling?.source ?? "")
    ).toBe(false);
    expect(
      items("follow-up-duplicate").filter(({ decoy }) => !decoy)
    ).toHaveLength(2);
    expect(
      gold("follow-up-duplicate").filter(
        ({ source, to, rel }) => rel === "refs" && !truth.sameItem(source, to)
      )
    ).toHaveLength(1);
    for (const entry of set.shared) {
      expect(entry.items.length).toBeGreaterThan(1);
      expect(truth.itemsOf(entry.subject).size).toBe(0);
      for (const target of truth.links.filter(
        ({ source }) => source === entry.subject
      )) {
        expect(truth.touches(entry.subject, target.to)).toBe(true);
      }
    }
    const decoys = set.workItems.filter(({ decoy }) => decoy);
    expect(decoys.length).toBeGreaterThan(0);
    expect(
      truth.links.some(({ fromSubject, to }) =>
        decoys.some(
          ({ subjects }) =>
            subjects.includes(fromSubject) || subjects.includes(to)
        )
      )
    ).toBe(false);
  });
}
