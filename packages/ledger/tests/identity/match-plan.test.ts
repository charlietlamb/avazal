import { describe, expect, test } from "bun:test";
import {
  anchorPerson,
  type CurrentJoin,
} from "../../src/identity/match/match-plan";
import type { MatchProfile } from "../../src/identity/match/pair-score";
import { FIXTURE, precisionRecall } from "./match-fixtures";
import { runMatchPlan } from "./run-match-plan";

const PROFILES: MatchProfile[] = FIXTURE.map((actor) => ({
  actor: actor.actor,
  emails: actor.emails ?? [],
  names: [actor.name, ...(actor.profileNames ?? [])],
  ...(actor.photo ? { photo: actor.photo } : {}),
}));

type Row = Awaited<ReturnType<typeof runMatchPlan>>[number];

const groupsOf = (rows: readonly Row[], keep: (row: Row) => boolean) =>
  [...Map.groupBy(rows.filter(keep), (row) => row.personId as string).values()]
    .map((group) => group.map((row) => row.actor as string))
    .filter((group) => group.length > 1);

const linked = (row: Row) => row.tier === "verified" || row.confidence >= 0.9;

const plan = await runMatchPlan(PROFILES, []);

describe("match plan", () => {
  test("yields to the event loop while preserving match order across slices", async () => {
    const profile = (actor: string, email?: string, photo?: string) => ({
      actor,
      emails: email === undefined ? [] : [email],
      names: [],
      photo,
    });
    const shared = "00ff00ff00ff00ff";
    const first = profile("slack:user:T1:Z", "one@example.invalid", shared);
    const second = profile("slack:user:T1:A", "two@example.invalid");
    const firstMatch = profile("github:user:z", "one@example.invalid");
    const secondMatch = profile("github:user:a", "two@example.invalid");
    const filler = Array.from({ length: 32 }, (_, index) =>
      profile(`linear:user:${index}`)
    );
    const profiles = [
      first,
      ...filler,
      second,
      secondMatch,
      firstMatch,
      profile("github:user:logo", undefined, shared),
      profile("slack:user:T1:LOGO", undefined, shared),
    ];

    let ticked = false;
    setImmediate(() => {
      ticked = true;
    });
    const plan = await runMatchPlan(profiles, []);

    expect(ticked).toBe(true);
    expect(
      plan.map(({ actor, method, confidence }) => [actor, method, confidence])
    ).toEqual([
      [first.actor, "match-anchor", 1],
      [firstMatch.actor, "match-email", 0.95],
      [second.actor, "match-anchor", 1],
      [secondMatch.actor, "match-email", 0.95],
    ]);
  });

  test("links the four real pairs, Linear included, and suggests nothing wrong", () => {
    expect(groupsOf(plan, linked).map((group) => group.toSorted())).toEqual([
      ["github:user:ay-rod", "linear:user:L-AY", "slack:user:T1:UAY"],
      ["github:user:johnyeocx", "slack:user:T1:UJY"],
      ["github:user:og2701", "slack:user:T1:UOW"],
    ]);
    const suggested = plan.filter(
      (row) => row.tier === "inferred" && row.confidence < 0.9
    );
    expect(suggested.map((row) => [row.actor, row.method]).toSorted()).toEqual([
      ["github:user:SirTenzin", "match-nearphoto"],
      ["github:user:sam", "match-firstname-unique"],
    ]);
  });

  test("scores 100% precision and recall on the fixture once suggestions are accepted", () => {
    expect(precisionRecall(groupsOf(plan, () => true))).toEqual({
      precision: 1,
      recall: 1,
    });
    expect(precisionRecall(groupsOf(plan, linked))).toEqual({
      precision: 1,
      recall: 5 / 7,
    });
  });

  test("leaves two different Johns apart", () => {
    const touched = new Set(plan.map((row) => row.actor as string));
    for (const actor of ["slack:user:T1:UJS", "github:user:johnd"]) {
      expect(touched.has(actor)).toBe(false);
    }
  });

  const CHARLIE: MatchProfile[] = [
    { actor: "slack:user:T1:UCL", emails: [], names: ["Charlie Lamb"] },
    { actor: "github:user:charlietlamb", emails: [], names: ["charlietlamb"] },
  ];

  test("a GitHub login spelling the only Slack person with that name links", async () => {
    expect(
      (await runMatchPlan(CHARLIE, [])).map((row) => [row.actor, row.method])
    ).toEqual([
      ["slack:user:T1:UCL", "match-anchor"],
      ["github:user:charlietlamb", "match-handle-unique"],
    ]);
  });

  test("a login spelling a name two Slack people share is only suggested", async () => {
    const rows = await runMatchPlan(
      [
        ...CHARLIE,
        { actor: "slack:user:T1:UCL2", emails: [], names: ["Charlie Lamb"] },
      ],
      []
    );
    expect(
      rows.map((row) => [row.actor, row.tier, row.method, row.personId])
    ).toEqual([
      [
        "slack:user:T1:UCL",
        "verified",
        "match-anchor",
        anchorPerson("slack:user:T1:UCL"),
      ],
      [
        "github:user:charlietlamb",
        "inferred",
        "match-handle",
        anchorPerson("slack:user:T1:UCL"),
      ],
    ]);
  });

  test("joins an existing person rather than minting a new one", async () => {
    const joins: CurrentJoin[] = [
      {
        actor: "slack:user:T1:UJY",
        personId: "per_john",
        tier: "verified",
        applied: true,
      },
    ];
    const rows = (await runMatchPlan(PROFILES, joins)).filter(
      (row) => row.actor === "github:user:johnyeocx"
    );
    expect(rows.map((row) => row.personId)).toEqual(["per_john" as never]);
  });

  test("moves matched accounts onto a member's own person once they connect", async () => {
    const anchor = anchorPerson("slack:user:T1:UAY");
    const joins: CurrentJoin[] = [
      {
        actor: "slack:user:T1:UAY",
        personId: "per_6179757368",
        tier: "verified",
        applied: true,
      },
      ...["github:user:ay-rod", "linear:user:L-AY"].map(
        (actor): CurrentJoin => ({
          actor,
          personId: anchor,
          tier: "inferred",
          applied: true,
        })
      ),
    ];
    const rows = (await runMatchPlan(PROFILES, joins)).filter((row) =>
      ["github:user:ay-rod", "linear:user:L-AY"].includes(row.actor)
    );
    expect(
      rows
        .map((row) => [row.actor as string, row.personId as string])
        .toSorted()
    ).toEqual([
      ["github:user:ay-rod", "per_6179757368"],
      ["linear:user:L-AY", "per_6179757368"],
    ]);
  });

  test("never merges two members' own people", async () => {
    const joins: CurrentJoin[] = [
      ["slack:user:T1:UAY", "per_61"],
      ["github:user:ay-rod", "per_62"],
    ].map(([actor, personId]) => ({
      actor: actor as string,
      personId: personId as string,
      tier: "verified",
      applied: true,
    }));
    expect(
      (await runMatchPlan(PROFILES, joins)).some((row) =>
        ["slack:user:T1:UAY", "github:user:ay-rod"].includes(row.actor)
      )
    ).toBe(false);
  });

  test("never re-suggests a dismissed pair", async () => {
    const person = anchorPerson("slack:user:T1:UTA");
    const joins: CurrentJoin[] = [
      {
        actor: "slack:user:T1:UTA",
        personId: person,
        tier: "verified",
        applied: true,
      },
      {
        actor: "github:user:SirTenzin",
        personId: person,
        tier: "rejected",
        applied: false,
      },
    ];
    expect(
      (await runMatchPlan(PROFILES, joins)).some(
        (row) => row.actor === "github:user:SirTenzin"
      )
    ).toBe(false);
  });

  test("is idempotent once its rows are written", async () => {
    const joins = plan.map(
      (row): CurrentJoin => ({
        actor: row.actor,
        personId: row.personId,
        tier: row.tier,
        applied: linked(row),
      })
    );
    expect(await runMatchPlan(PROFILES, joins)).toEqual([]);
  });
});
