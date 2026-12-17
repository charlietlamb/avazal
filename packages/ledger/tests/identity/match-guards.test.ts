import { describe, expect, test } from "bun:test";
import {
  anchorPerson,
  type CurrentJoin,
} from "../../src/identity/match/match-plan";
import { autoLinks } from "../../src/identity/match/match-rules";
import type { MatchProfile } from "../../src/identity/match/pair-score";
import { runMatchPlan } from "./run-match-plan";

const TANVIR: MatchProfile = {
  actor: "slack:user:T1:UTA",
  emails: [],
  names: ["Tanvir Ahmed"],
  photo: "00ff00ff00ff00ff",
};
const TENZIN: MatchProfile = {
  actor: "github:user:SirTenzin",
  emails: [],
  names: ["SirTenzin"],
  photo: "00ff00ff00ff00ff",
};

const join = (
  actor: string,
  personId: string,
  tier: CurrentJoin["tier"],
  applied: boolean
): CurrentJoin => ({ actor, personId, tier, applied });

describe("match guards", () => {
  test("a matching personal photo links on its own", async () => {
    expect(
      (await runMatchPlan([TANVIR, TENZIN], [])).map(
        (row) => row.actor as string
      )
    ).toEqual([TANVIR.actor, TENZIN.actor]);
  });

  test("a photo two people in one tool share, like a company logo, is not evidence", async () => {
    const logo = { ...TANVIR, actor: "slack:user:T1:ULOGO", names: ["Ops"] };
    expect(await runMatchPlan([TANVIR, logo, TENZIN], [])).toEqual([]);
  });

  test("a dismissed pair stays dismissed after the anchor moves to another person", async () => {
    const joins = [
      join(TANVIR.actor, "per_tanvir", "confirmed", true),
      join(TENZIN.actor, anchorPerson(TANVIR.actor), "rejected", false),
    ];
    expect(await runMatchPlan([TANVIR, TENZIN], joins)).toEqual([]);
  });

  test("a pending suggestion becomes a link once the evidence is strong", async () => {
    const owen: MatchProfile = {
      actor: "slack:user:T1:UOW",
      emails: [],
      names: ["Owen", "Owen Greenhalgh"],
    };
    const og: MatchProfile = {
      actor: "github:user:og2701",
      emails: [],
      names: ["og2701", "Owen Greenhalgh"],
    };
    const person = anchorPerson(owen.actor);
    const rows = await runMatchPlan(
      [owen, og],
      [
        join(owen.actor, person, "verified", true),
        join(og.actor, person, "inferred", false),
      ]
    );
    expect(rows.map((row) => [row.actor, row.method])).toEqual([
      [og.actor, "match-fullname-unique"],
    ]);
  });

  test("a first name alone, or a full name two people share, is never linked", async () => {
    const github: MatchProfile = {
      actor: "github:user:og2701",
      emails: [],
      names: ["og2701", "Owen Greenhalgh"],
    };
    const owens: MatchProfile[][] = [
      [{ actor: "slack:user:T1:UOW", emails: [], names: ["Owen"] }],
      ["UO1", "UO2"].map((id) => ({
        actor: `slack:user:T1:${id}`,
        emails: [],
        names: ["Owen Greenhalgh"],
      })),
    ];
    for (const slack of owens) {
      expect(
        (await runMatchPlan([...slack, github], [])).filter(
          (row) => row.actor === github.actor && autoLinks(row.confidence)
        )
      ).toEqual([]);
    }
  });

  test("an account a person linked by hand is never moved", async () => {
    const joins = [
      join(TANVIR.actor, "per_someone", "confirmed", true),
      join(TENZIN.actor, anchorPerson(TENZIN.actor), "verified", true),
    ];
    expect(
      (await runMatchPlan([TANVIR, TENZIN], joins)).some(
        (row) => row.actor === TANVIR.actor
      )
    ).toBe(false);
  });

  test("an account with a pending suggestion gets no second one", async () => {
    const owen: MatchProfile = {
      actor: "linear:user:L-OW",
      emails: [],
      names: ["Owen"],
      photo: "00ff00ff00ff0000",
    };
    const joins = [
      join(TANVIR.actor, "per_tanvir", "verified", true),
      join(owen.actor, "per_other", "inferred", false),
    ];
    expect(
      (await runMatchPlan([TANVIR, owen], joins)).some(
        (row) => row.actor === owen.actor
      )
    ).toBe(false);
  });
});
