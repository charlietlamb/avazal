import { describe, expect, test } from "bun:test";
import { autoLinks } from "../../src/identity/match/match-rules";
import { isPersonActor } from "../../src/identity/person-actor";
import { QUALITY_ORG, scoreGroups } from "./quality-org";
import { runMatchPlan } from "./run-match-plan";

type Row = Awaited<ReturnType<typeof runMatchPlan>>[number];

const people = QUALITY_ORG.filter(({ actor, names }) =>
  isPersonActor(actor, names.at(-1))
);
const plan = await runMatchPlan(people, []);

const groupsOf = (keep: (row: Row) => boolean) =>
  [...Map.groupBy(plan.filter(keep), (row) => row.personId as string).values()]
    .map((group) => group.map((row) => row.actor as string))
    .filter((group) => group.length > 1);

const linked = (row: Row) =>
  row.tier === "verified" || autoLinks(row.confidence);

const rate = (part: number, whole: number) => (whole === 0 ? 1 : part / whole);

const measure = (keep: (row: Row) => boolean) => {
  const score = scoreGroups(groupsOf(keep));
  return {
    ...score,
    precision: rate(score.hits, score.found),
    recall: rate(score.hits, score.truth),
  };
};

describe("match quality on a synthetic org", () => {
  const links = measure(linked);
  const withSuggestions = measure(() => true);
  console.table({ links, withSuggestions });

  test("bots never become people", () => {
    expect(QUALITY_ORG.length - people.length).toBe(9);
    expect(links.botPairs + withSuggestions.botPairs).toBe(0);
  });

  test("auto-links are precise", () => {
    expect(links.precision).toBe(1);
    expect(links.recall).toBeGreaterThanOrEqual(0.45);
  });

  test("suggestions cover most of the rest without many wrong ones", () => {
    expect(withSuggestions.recall).toBeGreaterThan(links.recall);
    expect(withSuggestions.precision).toBeGreaterThanOrEqual(0.85);
  });
});
