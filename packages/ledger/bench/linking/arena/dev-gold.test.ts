import { expect, test } from "bun:test";
import { adjudications } from "../corpora/synthetic/dev-adjudication";
import { pairedSuite } from "../paired-suite";
import type { LinkDecision } from "./contract";
import { type ArenaRow, scoreArena } from "./score";

const { world } = pairedSuite("dev");
const family = () => "scenario";
const has = (from: string, to: string) =>
  world.truth.links.some((link) => link.fromSubject === from && link.to === to);
const focalOf = (subject: string) => {
  const focal = world.inputs.find((input) => input.subject === subject);
  if (!focal) {
    throw new Error(`no dev input ${subject}`);
  }
  return focal;
};
const exact = (target: string, relation: LinkDecision["relation"]) => ({
  level: "exact" as const,
  target,
  relation,
  confidence: 0.9,
  evidence: [],
});
const score = (focal: ArenaRow["focal"], decisions: LinkDecision[]) =>
  scoreArena(world, family, [
    { focal, decisions, calls: [], failedCalls: 0, ms: 1 },
  ]).slices.all?.exact;
const only = (verdict: string) =>
  adjudications.filter((entry) => entry.verdict === verdict);

test("dev gold drops unreachable and demoted edges and keeps required refs", () => {
  for (const { from, to } of [...only("unreachable"), ...only("demote")]) {
    expect(has(from, to)).toBe(false);
  }
  for (const { from, to } of only("required")) {
    expect(has(from, to)).toBe(true);
  }
});

test("an acceptable non-gold pick is neutral and a twin pick counts as its primary", () => {
  const [acceptable] = only("acceptable").filter(
    ({ from, to }) => !has(from, to)
  );
  if (!acceptable) {
    throw new Error("no acceptable pair");
  }
  expect(
    score(focalOf(acceptable.from), [exact(acceptable.to, "implements")])?.picks
  ).toBe(0);
  const [twin, gold] =
    only("twin")
      .map(
        (entry) =>
          [
            entry,
            world.truth.links.find(
              (link) => link.to === entry.to && link.fromSubject !== entry.from
            ),
          ] as const
      )
      .find(([, link]) => link) ?? [];
  if (!(twin && gold)) {
    throw new Error("no twin with gold");
  }
  const twinScore = score(focalOf(gold.fromSubject), [
    exact(twin.from, gold.rel),
  ]);
  expect(twinScore?.picks).toBe(1);
  expect(twinScore?.precision).toBe(1);
});
