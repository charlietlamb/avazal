import { describe, expect, test } from "bun:test";
import { worldOf } from "../../../corpus";
import { isSlack } from "../../../paired-context";
import { sourcesOf } from "../../../regression-candidates";
import { scenarioFamily } from "../scenarios";
import { FAMILIES } from "./config";
import { conversationCorpus } from "./index";

const MIN_FOCALS = 500;
const MIN_PER_FAMILY = 60;

const load = (split: "dev" | "test") => {
  const world = worldOf(conversationCorpus(split));
  const families = new Map(
    world.set.workItems.map(({ orgId, category }) => [
      orgId,
      scenarioFamily(category),
    ])
  );
  const focals = [
    ...world.inputs.filter(isSlack),
    ...sourcesOf(world.inputs.filter((input) => !isSlack(input))),
  ];
  const familyOf = ({ organizationId }: { organizationId: string }) =>
    families.get(organizationId) ?? "unknown";
  return { world, focals, familyOf };
};

const dev = load("dev");
const test_ = load("test");

const tally = (loaded: typeof dev) => {
  const goldFrom = new Set(loaded.world.truth.links.map((l) => l.fromSubject));
  const perFamily = Object.fromEntries(
    FAMILIES.map((family) => [
      family,
      loaded.focals.filter((focal) => loaded.familyOf(focal) === family).length,
    ])
  );
  const relCounts = Object.fromEntries(
    Map.groupBy(loaded.world.truth.links, ({ rel }) => rel)
      .entries()
      .map(([rel, links]) => [rel, links.length])
  );
  const negatives = loaded.focals.filter(
    (focal) =>
      loaded.familyOf(focal) === "negative" && !goldFrom.has(focal.subject)
  );
  return {
    perFamily,
    relCounts,
    total: loaded.focals.length,
    negativeShare: negatives.length / loaded.focals.length,
  };
};

for (const [split, loaded] of [
  ["dev", dev],
  ["test", test_],
] as const) {
  const stats = tally(loaded);
  describe(`${split} conversation corpus`, () => {
    test("reports focal counts and clears the family floors", () => {
      console.log(split, JSON.stringify(stats));
      expect(stats.total).toBeGreaterThanOrEqual(MIN_FOCALS);
      for (const family of FAMILIES) {
        expect(stats.perFamily[family]).toBeGreaterThanOrEqual(MIN_PER_FAMILY);
      }
      expect(stats.negativeShare).toBeGreaterThanOrEqual(0.2);
      expect(stats.negativeShare).toBeLessThanOrEqual(0.3);
    });

    test("every gold link has existing endpoints and a target before the focal", () => {
      const { world } = loaded;
      const bySubject = new Map(
        world.inputs.map((input) => [input.subject, input])
      );
      const firstSeen = new Map<string, number>();
      for (const input of world.inputs) {
        firstSeen.set(
          input.subject,
          Math.min(firstSeen.get(input.subject) ?? input.seq, input.seq)
        );
      }
      const items = new Set(world.set.workItems.map(({ id }) => id));
      expect(world.truth.links.length).toBeGreaterThan(0);
      for (const link of world.truth.links) {
        const from = bySubject.get(link.fromSubject);
        const to = bySubject.get(link.to);
        expect(from).toBeDefined();
        expect(to).toBeDefined();
        expect(items.has(link.workItem)).toBe(true);
        expect(["discusses", "implements", "touches"]).toContain(link.rel);
        expect(Date.parse(to?.occurredAt ?? "")).toBeLessThan(
          Date.parse(from?.occurredAt ?? "")
        );
        expect(firstSeen.get(link.to) ?? 0).toBeLessThan(
          firstSeen.get(link.fromSubject) ?? 0
        );
      }
    });

    test("events are strictly ordered with unique keys and sequences", () => {
      const { inputs } = loaded.world;
      const times = inputs.map(({ occurredAt }) => occurredAt);
      expect(times).toEqual(times.toSorted());
      expect(new Set(inputs.map(({ seq }) => seq)).size).toBe(inputs.length);
      expect(
        new Set(
          loaded.world.set.events.map(({ input }) => input.idempotencyKey)
        ).size
      ).toBe(inputs.length);
    });

    test("every family is recoverable from the work item categories", () => {
      const seen = new Set(
        loaded.world.set.workItems.map(({ category }) =>
          scenarioFamily(category)
        )
      );
      expect([...seen].sort()).toEqual([...FAMILIES].sort());
      for (const { orgId, category } of loaded.world.set.workItems) {
        const peers = loaded.world.set.workItems.filter(
          (item) => item.orgId === orgId
        );
        expect(new Set(peers.map((p) => scenarioFamily(p.category))).size).toBe(
          1
        );
        expect(category.includes("/")).toBe(true);
      }
    });
  });
}

describe("split isolation", () => {
  const idsOf = (loaded: typeof dev) => ({
    orgs: new Set(loaded.world.set.events.map(({ orgId }) => orgId)),
    people: new Set([
      ...loaded.world.set.people.map(({ personId }) => personId),
      ...loaded.world.set.actors.map(({ actor }) => actor),
    ]),
    titles: new Set(
      loaded.world.inputs
        .filter(({ type }) => type === "linear.issue.created")
        .map(({ title }) => title)
    ),
    texts: new Set(
      loaded.world.inputs.flatMap(({ text }) => (text ? [text] : []))
    ),
  });
  const a = idsOf(dev);
  const b = idsOf(test_);

  test("dev and test share no orgs, people, titles or message text", () => {
    expect(a.orgs.intersection(b.orgs).size).toBe(0);
    expect(a.people.intersection(b.people).size).toBe(0);
    expect(a.titles.intersection(b.titles).size).toBe(0);
    expect(a.texts.intersection(b.texts).size).toBe(0);
    expect(a.titles.size).toBeGreaterThan(100);
  });

  test("building dev yields only dev orgs", () => {
    expect(dev.world.set.workItems.every(({ split }) => split === "dev")).toBe(
      true
    );
    expect(
      test_.world.set.workItems.every(({ split }) => split === "test")
    ).toBe(true);
    expect([...a.orgs].every((org) => !b.orgs.has(org))).toBe(true);
  });

  test("generation is deterministic", () => {
    expect(conversationCorpus("dev")).toEqual(conversationCorpus("dev"));
    expect(conversationCorpus("test")).toEqual(conversationCorpus("test"));
  });
});
