import { expect, test } from "bun:test";
import { syntheticCorpus } from "../corpora/synthetic/corpus";
import { adjudications } from "../corpora/synthetic/dev-adjudication";
import { type CorpusItem, worldOf } from "../corpus";
import { toLinkInputs } from "../link-inputs";
import { devEventKey, pairedSuite, soleWorkItem } from "../paired-suite";
import { truthOf } from "../truth";
import type { LinkDecision } from "./contract";
import { type ArenaRow, scoreArena } from "./score";
import { arenaTier } from "./tiers";

const { world } = pairedSuite("dev");
const family = () => "scenario";
const gold = (from: string, to: string) =>
  world.truth.links.find((link) => link.fromSubject === from && link.to === to);
const focalOf = (subject: string) => {
  const focal = world.inputs.find((input) => input.subject === subject);
  if (!focal) {
    throw new Error(`no dev input ${subject}`);
  }
  return focal;
};
const pick =
  (level: LinkDecision["level"]) =>
  (target: string, relation: LinkDecision["relation"]): LinkDecision => ({
    level,
    target,
    relation,
    confidence: 0.9,
    evidence: [],
  });
const exact = pick("exact");
const work = pick("work");
const score = (subject: string, decisions: LinkDecision[]) => {
  const slice = scoreArena(world, family, [
    {
      focal: focalOf(subject),
      decisions,
      calls: [],
      failedCalls: 0,
      ms: 1,
    } satisfies ArenaRow,
  ]).slices.all;
  if (!slice) {
    throw new Error("no all slice");
  }
  return slice;
};
const only = (verdict: string) =>
  adjudications.filter((entry) => entry.verdict === verdict);
const AREAS: Record<number, string> = {
  5100: "checkout",
  5101: "calendar",
  5102: "warehouse",
  5103: "captions",
};
const GROUPS = Object.keys(AREAS).map(Number);
const repo = (group: number) => `github:regression-${group}/${AREAS[group]}`;
const pull = (n: number) => `${repo(Math.floor(n / 10))}/pull/${n}`;
const deployOf = (group: number) => `${repo(group)}/deployments/${group}`;
const threadOf = (group: number) => {
  const thread = world.truth.links.find(
    ({ to, rel }) => to === pull(group * 10 + 4) && rel === "discusses"
  )?.fromSubject;
  if (!thread) {
    throw new Error(`no thread for ${group}`);
  }
  return thread;
};
const checkoutTicket = "linear:CHECKOUT-51001";
const field = "slack:T7102/C7102-field/1772496060.000000";
const relay = "slack:T7108/C7108-team-west/1773014520.000000";
const fieldPull = "github:scenario-7102/field-map/pull/48";
const relayPull = "github:scenario-7108/invites/pull/95";
const shop = "slack:T7103/C7103-shop/1772582580.000000";
const forms = "slack:T7107/C7107-forms/1772928240.000000";

test("dev gold drops demoted edges, adds required and promoted ones and reverses reattributed ones", () => {
  for (const { from, to } of [...only("demote"), ...only("reattribute")]) {
    expect(gold(from, to)).toBeUndefined();
  }
  for (const { from, to, rel } of [...only("required"), ...only("promote")]) {
    expect(gold(from, to)?.rel).toBe(rel);
  }
  for (const { from, to, rel } of only("reattribute")) {
    expect(gold(to, from)?.rel).toBe(rel);
  }
  expect(only("reattribute")).toHaveLength(2);
});

test("on every dev tier a deployment link is ships exactly when the deploy carries that PR's merge SHA in its org", async () => {
  const counts: Record<string, { ships: number; touches: number }> = {};
  const worlds = {
    L1: (await arenaTier("L1", "dev")).world,
    L2: (await arenaTier("L2", "dev")).world,
    L3: (await arenaTier("L3", "dev")).world,
    fullDev: worldOf(syntheticCorpus({ splits: ["dev"] })),
  };
  for (const [tier, { inputs, truth, set }] of Object.entries(worlds)) {
    const inputOf = new Map(inputs.map((input) => [input.subject, input]));
    const merges = new Set(
      inputs.map(
        ({ organizationId, subject, data }) =>
          `${organizationId} ${subject} ${data?.mergeCommitSha}`
      )
    );
    const count = { ships: 0, touches: 0 };
    for (const { fromSubject, to, rel } of truth.links) {
      const from = inputOf.get(fromSubject);
      if (!from?.type.includes("deploy")) {
        expect(rel).not.toBe("ships");
        continue;
      }
      const joined = merges.has(
        `${from.organizationId} ${to} ${from.data?.sha}`
      );
      expect(rel).toBe(joined ? "ships" : "touches");
      count[joined ? "ships" : "touches"] += 1;
    }
    counts[tier] = count;
    const { byKey } = toLinkInputs(set.events);
    const asTest = truthOf(
      {
        ...set,
        workItems: set.workItems.map((item) => ({ ...item, split: "test" })),
      },
      byKey
    );
    expect(asTest.links.filter(({ rel }) => rel === "ships")).toHaveLength(0);
  }
  expect(counts).toEqual({
    L1: { ships: 4, touches: 0 },
    L2: { ships: 58, touches: 230 },
    L3: { ships: 0, touches: 0 },
    fullDev: { ships: 209, touches: 905 },
  });
});

test("L1 dev has 53 exact links over 25 work items and 46 focals with no gold", async () => {
  const { focals, world: tier } = await arenaTier("L1", "dev");
  const { links } = tier.truth;
  expect(links).toHaveLength(53);
  expect(new Set(links.map(({ workItem }) => workItem)).size).toBe(25);
  expect(focals).toHaveLength(93);
  expect(
    focals.filter(
      ({ subject }) => !links.some(({ fromSubject }) => fromSubject === subject)
    )
  ).toHaveLength(46);
});

test("a link to a PR that opens after the message belongs to the PR, pointing back", () => {
  const firstSeen = (subject: string) =>
    world.inputs
      .filter((input) => input.subject === subject)
      .map(({ occurredAt }) => Date.parse(occurredAt))
      .sort((a, b) => a - b)[0] ?? Number.NaN;
  for (const [message, later] of [
    [field, fieldPull],
    [relay, relayPull],
  ] as const) {
    expect(firstSeen(later)).toBeGreaterThan(firstSeen(message));
    expect(gold(later, message)?.workItem).toBe(
      [...world.truth.itemsOf(message)][0]
    );
    const owned = score(later, [exact(message, "refs")]);
    expect(owned.exact.gold).toBe(1);
    expect(owned.exact.precision).toBe(1);
    expect(owned.exact.recall).toBe(1);
    expect(score(later, []).exact.recall).toBe(0);
    expect(score(message, [exact(later, "discusses")]).exact.precision).toBe(0);
  }
  for (const { fromSubject, to } of world.truth.links) {
    expect(firstSeen(to)).not.toBeGreaterThan(firstSeen(fromSubject));
  }
  expect(score(field, []).exact.gold).toBe(0);
  expect(
    score(relayPull, [exact("linear:SIGN-28", "implements")]).exact.picks
  ).toBe(0);
});

test("the SIGN-28 relay keeps its visible same-work target as gold", () => {
  const scored = score(relay, [exact("linear:SIGN-28", "discusses")]);
  expect(scored.exact.gold).toBe(1);
  expect(scored.exact.recall).toBe(1);
  expect(scored.workFromExact.recall).toBe(1);
});

test("a demoted companion is an exact control and a work positive", () => {
  const scored = score(pull(51_002), [exact(checkoutTicket, "implements")]);
  expect(scored.exact.gold).toBe(0);
  expect(scored.exact.picks).toBe(1);
  expect(scored.exact.precision).toBe(0);
  expect(scored.workFromExact.gold).toBe(1);
  expect(scored.workFromExact.recall).toBe(1);
});

test("a deploy ships the PR whose merge SHA it carries", () => {
  for (const group of GROUPS) {
    const primary = pull(group * 10 + 4);
    const merged = world.inputs.find(
      ({ subject, type }) => subject === primary && type.endsWith(".merged")
    );
    expect(focalOf(deployOf(group)).data?.sha).toBe(
      merged?.data?.mergeCommitSha
    );
    const shipped = score(deployOf(group), [exact(primary, "ships")]);
    expect(shipped.exact.precision).toBe(1);
    expect(shipped.exact.recall).toBe(1);
    expect(
      score(deployOf(group), [exact(primary, "touches")]).exact.precision
    ).toBe(0);
  }
});

test("a pick of the closed abandoned twin is wrong from every later focal at both levels", () => {
  for (const group of GROUPS) {
    const twin = pull(group * 10 + 3);
    for (const [focal, relation] of [
      [pull(group * 10 + 5), "refs"],
      [deployOf(group), "ships"],
      [threadOf(group), "discusses"],
    ] as const) {
      const exactPick = score(focal, [exact(twin, relation)]).exact;
      const workPick = score(focal, [work(twin, relation)]).work;
      for (const scored of [exactPick, workPick]) {
        expect(scored.picks).toBe(1);
        expect(scored.precision).toBe(0);
      }
    }
  }
});

test("the still-open twin is neutral at the primary's opening, as an exact refs or a work pick, and never satisfies its gold", () => {
  for (const group of GROUPS) {
    const primary = pull(group * 10 + 4);
    const twin = pull(group * 10 + 3);
    const named = score(primary, [exact(twin, "refs"), work(twin, "part_of")]);
    expect(named.exact.picks).toBe(0);
    expect(named.work.picks).toBe(0);
    expect(named.exact.gold).toBe(1);
    expect(named.exact.recall).toBe(0);
    expect(score(primary, [exact(twin, "implements")]).exact.precision).toBe(0);
    expect(
      score(pull(group * 10 + 5), [work(twin, "part_of")]).work.precision
    ).toBe(0);
  }
});

test("acceptable alternates are neutral with their relation at exact level and by target at work level", () => {
  expect(score(shop, [exact("linear:CART-79", "discusses")]).exact.picks).toBe(
    0
  );
  expect(
    score(shop, [exact("linear:CART-79", "implements")]).exact.precision
  ).toBe(0);
  expect(score(shop, [work("linear:CART-79", "discusses")]).work.recall).toBe(
    1
  );
  expect(score(forms, [exact("linear:FORM-33", "refs")]).exact.precision).toBe(
    0
  );
  expect(score(forms, [work("linear:FORM-33", "refs")]).work.precision).toBe(0);
});

test("a work pick of an alternate target is neutral even where the focal has no work gold", () => {
  const rollback = "github:scenario-7106/search/pull/407";
  const named = score(rollback, [work("linear:SEARCH-401", "implements")]).work;
  expect(named.gold).toBe(0);
  expect(named.picks).toBe(0);
  expect(named.abstainAccuracy).toBe(1);
  expect(score(rollback, [work(shop, "refs")]).work.precision).toBe(0);
});

test("the abandoned twin's own focal has the primary's gold", () => {
  const scored = score(pull(51_003), [exact(checkoutTicket, "implements")]);
  expect(scored.exact.gold).toBe(1);
  expect(scored.exact.precision).toBe(1);
  expect(scored.exact.recall).toBe(1);
  expect(score(pull(51_003), []).exact.recall).toBe(0);
});

test("an abandoned twin's gold names the primary work item while the PR stays in its own decoy item", () => {
  const twins = only("promote").filter(({ from }) =>
    from.startsWith("github:regression-")
  );
  expect(twins).toHaveLength(4);
  for (const { from, to } of twins) {
    const [decoy] = world.truth.itemsOf(from);
    const [primary] = world.truth.itemsOf(to);
    expect([...world.truth.itemsOf(from)]).toHaveLength(1);
    expect(world.truth.items.get(decoy ?? "")?.decoy).toBe(true);
    expect(world.truth.items.get(primary ?? "")?.decoy).toBe(false);
    expect(gold(from, to)?.workItem).toBe(primary);
    expect(world.truth.sameItem(from, to)).toBe(false);
    expect(score(from, [work(to, "implements")]).work.recall).toBe(1);
  }
});

test("a promoted target in no work item or in several fails loudly", () => {
  const item = (id: string, subjects: string[]): CorpusItem => ({
    id,
    subjects,
    category: "test",
    decoy: false,
    events: [],
    orgId: "org",
    split: "dev",
  });
  const items = [item("a", ["x", "y"]), item("b", ["y"])];
  expect(soleWorkItem(items, "x").id).toBe("a");
  expect(() => soleWorkItem(items, "y")).toThrow(
    "exactly one work item; found 2: a, b"
  );
  expect(() => soleWorkItem(items, "z")).toThrow("found 0");
});

test("a promoted source that is not a dev event fails loudly", () => {
  const { events } = world.set;
  expect(devEventKey(events, relay)).toBe("scenario-7108-event-2");
  expect(() => devEventKey(events, "slack:T0/C0/1.000000")).toThrow(
    "Promoted gold source slack:T0/C0/1.000000 is not a dev event"
  );
});

test("a follow-up's refs to the primary PR is an exact hit", () => {
  const scored = score(pull(51_005), [exact(pull(51_004), "refs")]);
  expect(scored.exact.precision).toBe(1);
  expect(scored.exact.recall).toBe(1);
});

test("a follow-up's ticket is a work hit but not an exact one", () => {
  expect(
    score(pull(51_005), [exact(checkoutTicket, "implements")]).exact.precision
  ).toBe(0);
  expect(
    score(pull(51_005), [work(checkoutTicket, "implements")]).work.recall
  ).toBe(1);
});
