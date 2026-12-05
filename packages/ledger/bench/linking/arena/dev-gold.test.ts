import { expect, test } from "bun:test";
import { adjudications } from "../corpora/synthetic/dev-adjudication";
import type { CorpusItem } from "../corpus";
import { pairedSuite, soleWorkItem } from "../paired-suite";
import type { LinkDecision } from "./contract";
import { type ArenaRow, scoreArena } from "./score";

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
const pull = (n: number) =>
  `github:regression-${Math.floor(n / 10)}/${n < 51_010 ? "checkout" : "calendar"}/pull/${n}`;
const checkoutTicket = "linear:CHECKOUT-51001";
const relay = "slack:T7108/C7108-team-west/1773014520.000000";
const shop = "slack:T7103/C7103-shop/1772582580.000000";
const forms = "slack:T7107/C7107-forms/1772928240.000000";

test("dev gold drops unreachable and demoted edges and adds required and promoted ones", () => {
  for (const { from, to } of [...only("unreachable"), ...only("demote")]) {
    expect(gold(from, to)).toBeUndefined();
  }
  for (const { from, to, rel } of [...only("required"), ...only("promote")]) {
    expect(gold(from, to)?.rel).toBe(rel);
  }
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

test("a pick of the closed abandoned decoy stays wrong", () => {
  const thread = world.truth.links.find(
    ({ to, rel }) => to === pull(51_014) && rel === "discusses"
  )?.fromSubject;
  if (!thread) {
    throw new Error("no calendar thread");
  }
  const deploy = "github:regression-5100/checkout/deployments/5100";
  for (const [focal, relation, decoy] of [
    [pull(51_005), "refs", pull(51_003)],
    [deploy, "touches", pull(51_003)],
    [thread, "discusses", pull(51_013)],
  ] as const) {
    const scored = score(focal, [exact(decoy, relation)]);
    expect(scored.exact.picks).toBe(1);
    expect(scored.exact.precision).toBe(0);
  }
});

test("acceptable alternates are neutral only at exact level with their relation", () => {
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
  const scored = score(pull(51_005), [work(pull(51_003), "refs")]);
  expect(scored.work.picks).toBe(1);
  expect(scored.work.precision).toBe(0);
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
