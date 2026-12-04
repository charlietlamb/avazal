import { expect, test } from "bun:test";
import { Effect, Schema } from "effect";
import { LedgerEvent } from "../../src/event";
import { runIdentityEvaluation } from "./identity-evaluation";
import { identityInput, identityTruth } from "./identity-fixtures";

const fixtureCase = (name: string) => {
  const item = identityTruth.find((entry) => entry.case === name);
  if (!item) {
    throw new Error(`Missing fixture: ${name}`);
  }
  return item;
};

const row = (actor: string, personId: string, p: number, chosen = false) => ({
  orgId: identityInput.orgId,
  actor,
  personId,
  p,
  chosen,
  failed: false,
});

test("uses valid synthetic context without sending truth to the linker", async () => {
  Schema.decodeUnknownSync(Schema.Array(LedgerEvent))(identityInput.context);
  await Effect.runPromise(
    runIdentityEvaluation((input) => {
      expect(input).toEqual({ ...identityInput, mode: "jev" });
      expect(input.events).toEqual([]);
      return Effect.succeed({ assertions: [], identity: [] });
    }, "jev")
  );
});

test("scores shortlist coverage, model probabilities, and producer choices separately", async () => {
  const shared = fixtureCase("shared-work-namesakes");
  const email = fixtureCase("claimed-email-only");
  const namesake = fixtureCase("namesake-not-in-directory");
  const identity = [
    row(shared.actor, "per_firth", 0.8),
    row(shared.actor, "per_firth_other", 0.6),
    { ...row(email.actor, "per_sun", 0), failed: true },
    row(namesake.actor, "per_yang", 0.1),
  ];
  const result = await Effect.runPromise(
    runIdentityEvaluation(
      () => Effect.succeed({ assertions: [], identity }),
      "jev"
    )
  );
  expect(result.shortlistRecall).toEqual({ found: 2, total: 5 });
  expect(result.judgeAccuracy).toEqual({
    scoreThreshold: 0.5,
    correct: 2,
    total: 3,
    positives: 1,
    negatives: 2,
    failed: 1,
  });
  expect(result.proposalAccuracy).toEqual({ correct: 1, total: 6 });
  expect(
    result.cases.find(({ actor }) => actor === email.actor)?.pairs
  ).toEqual([
    { personId: "per_sun", samePerson: true, score: null, chosen: false },
  ]);

  const corrected = await Effect.runPromise(
    runIdentityEvaluation(
      () =>
        Effect.succeed({
          assertions: [],
          identity: [
            row(shared.actor, "per_firth", 0.8, true),
            row(shared.actor, "per_firth_other", 0.2),
            ...identity.slice(2),
          ],
        }),
      "jev"
    )
  );
  expect(corrected.shortlistRecall).toEqual(result.shortlistRecall);
  expect(corrected.judgeAccuracy.correct).toBe(3);
  expect(corrected.proposalAccuracy.correct).toBe(2);
});

test("rejects a linker result with no identity output", async () => {
  const result = Effect.runPromise(
    runIdentityEvaluation(() => Effect.succeed({ assertions: [] }), "jev")
  );
  await expect(result).rejects.toThrow();
});
