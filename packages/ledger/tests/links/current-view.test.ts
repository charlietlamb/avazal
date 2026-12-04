import { describe, expect, test } from "bun:test";
import type { IdentityRow } from "../../src/identity/identity-row";
import { identityView } from "../../src/identity/identity-view";
import { currentView, viewsAt } from "../../src/links/current-view";
import type { LogRow } from "../../src/links/log-row";

const permutations = <A>(items: readonly A[]): A[][] =>
  items.length <= 1
    ? [[...items]]
    : items.flatMap((item, index) =>
        permutations([...items.slice(0, index), ...items.slice(index + 1)]).map(
          (rest) => [item, ...rest]
        )
      );

const link = (
  seq: number,
  key: string,
  overrides: Partial<LogRow> = {}
): LogRow => ({
  seq,
  key,
  from: key === "ba" ? "pr:b" : "pr:a",
  to: key === "ba" ? "pr:a" : "pr:b",
  rel: key === "ab-mentions" ? "mentions" : "fixes",
  op: "assert",
  tier: "extracted",
  confidence: 0.5,
  method: "rule",
  linkerVersion: "1.2",
  evidenceHash: "00",
  ...overrides,
});

const person = (
  seq: number,
  personId: string,
  overrides: Partial<IdentityRow> = {}
): IdentityRow => ({
  seq,
  actor: "slack:user:t1:u1",
  personId,
  op: "assert",
  tier: "verified",
  confidence: 1,
  method: "email",
  ...overrides,
});

const log: readonly LogRow[] = [
  link(1, "ab", { linkerVersion: "1.10", confidence: 0.9 }),
  link(2, "ab", { linkerVersion: "1.9", confidence: 0.4 }),
  link(3, "ba", { tier: "auto" }),
  link(4, "ba", { op: "retract" }),
  link(5, "ba", { tier: "inferred", confidence: 0.3 }),
  link(6, "ab", { tier: "confirmed", decidedBy: "per_lee" }),
  link(7, "ab", { op: "retract", linkerVersion: "1.10" }),
];

describe("currentView", () => {
  test("gives the same view for every permutation of a log", () => {
    const expected = currentView(log);
    expect(expected.get("ab")).toMatchObject({
      tier: "confirmed",
      basis: "per_lee",
    });
    expect(expected.get("ba")).toMatchObject({
      tier: "inferred",
      confidence: 0.3,
    });
    for (const order of permutations(log)) {
      expect(currentView(order)).toEqual(expected);
    }
  });

  test("a newer linker version supersedes an older one whatever their seqs", () => {
    const view = currentView(
      [log[0], log[1]].filter((row) => row !== undefined)
    );
    expect(view.get("ab")).toMatchObject({ confidence: 0.9 });
  });

  test("a human rejection blocks every machine relation on the pair, both ways", () => {
    const rejected = [
      link(1, "ab", { tier: "auto", confidence: 0.95 }),
      link(2, "ba", { tier: "extracted" }),
      link(3, "ab-mentions", { tier: "inferred" }),
      link(4, "ab", {
        tier: "rejected",
        decidedBy: "per_lee",
        linkerVersion: "9",
      }),
      link(5, "ba", { tier: "extracted", linkerVersion: "10" }),
    ];
    for (const order of permutations(rejected)) {
      const view = currentView(order);
      expect(view.get("ab")).toMatchObject({ tier: "rejected", decided: true });
      expect(view.get("ba")).toBeUndefined();
      expect(view.get("ab-mentions")).toBeUndefined();
    }
  });

  test("versions that collate equal still order totally, so arrival order never matters", () => {
    const tied = [
      link(1, "ab", { linkerVersion: "1.01", confidence: 0.1 }),
      link(2, "ab", { linkerVersion: "1.1", confidence: 0.9 }),
      link(3, "ab", { linkerVersion: "1.001", confidence: 0.5 }),
    ];
    const expected = currentView(tied);
    for (const order of permutations(tied)) {
      expect(currentView(order)).toEqual(expected);
    }
  });

  test("a rejected retract still blocks the pair, and only a later human decision lifts it", () => {
    const rejected = [
      link(1, "ba", { tier: "extracted" }),
      link(2, "ab", { tier: "rejected", decidedBy: "per_lee" }),
      link(3, "ab", { op: "retract", tier: "rejected", decidedBy: "per_lee" }),
    ];
    for (const order of permutations(rejected)) {
      const view = currentView(order);
      expect(view.get("ab")).toMatchObject({ tier: "rejected" });
      expect(view.get("ba")).toBeUndefined();
    }
    const lifted = currentView([
      ...rejected,
      link(4, "ab", { tier: "confirmed", decidedBy: "per_lee" }),
    ]);
    expect(lifted.get("ab")).toMatchObject({ tier: "confirmed" });
    expect(lifted.get("ba")).toMatchObject({ tier: "extracted" });
  });
});

describe("viewsAt", () => {
  test("matches currentView of every prefix in one pass, whatever the row order", () => {
    const steps = [
      ...log,
      link(8, "ab", { linkerVersion: "1.01", confidence: 0.1 }),
      link(9, "ba", { tier: "rejected", decidedBy: "per_lee" }),
      link(10, "ab-mentions", { linkerVersion: "1.001", confidence: 0.5 }),
      link(11, "ba", {
        op: "retract",
        tier: "confirmed",
        decidedBy: "per_lee",
      }),
    ];
    const seqs = steps.map(({ seq }) => seq);
    const expected = seqs.map((at) => ({
      at,
      view: currentView(steps.filter((row) => row.seq <= at)),
    }));
    for (const order of [steps, steps.toReversed()]) {
      expect(viewsAt(order, seqs.toReversed())).toEqual(expected);
    }
  });
});

describe("identityView", () => {
  const rows: readonly IdentityRow[] = [
    person(1, "per_ann"),
    person(2, "per_bob", { tier: "inferred", confidence: 0.6 }),
    person(3, "per_bob", { tier: "confirmed", decidedBy: "per_admin" }),
    person(4, "per_cat", { tier: "rejected", decidedBy: "per_admin" }),
    person(5, "per_cat", { tier: "verified" }),
    person(6, "per_dan", {
      op: "retract",
      tier: "rejected",
      decidedBy: "per_admin",
    }),
    person(7, "per_dan", { tier: "verified" }),
  ];

  test("folds the same way in every order, with one applied person", () => {
    const expected = identityView(rows);
    expect(expected).toEqual([
      { personId: "per_ann", tier: "verified", confidence: 1, applied: false },
      { personId: "per_bob", tier: "confirmed", confidence: 1, applied: true },
      { personId: "per_cat", tier: "rejected", confidence: 1, applied: false },
      { personId: "per_dan", tier: "rejected", confidence: 1, applied: false },
    ]);
    for (const order of permutations(rows)) {
      expect(identityView(order)).toEqual(expected);
    }
  });
});
