import { Effect, Schema } from "effect";
import type { LinkerInput, LinkerResult } from "../linker/linker-contract";
import { identityInput, identityTruth } from "./identity-fixtures";

const Decisions = Schema.Array(
  Schema.Struct({
    orgId: Schema.String,
    actor: Schema.String,
    personId: Schema.String,
    p: Schema.Number.pipe(Schema.between(0, 1)),
    chosen: Schema.Boolean,
    failed: Schema.Boolean,
  })
);
const scoreThreshold = 0.5;

type Link = (input: LinkerInput) => Effect.Effect<LinkerResult, unknown>;

export const runIdentityEvaluation = (link: Link, mode: "fake" | "jev") =>
  Effect.gen(function* () {
    const result = yield* link({ ...identityInput, mode });
    const decisions = yield* Schema.decodeUnknown(Decisions)(result.identity);
    const cases = identityTruth.map(({ actor, personId, case: name }) => {
      const pairs = decisions
        .filter(
          (row) => row.orgId === identityInput.orgId && row.actor === actor
        )
        .map((row) => ({
          personId: row.personId,
          samePerson: row.personId === personId,
          score: row.failed ? null : row.p,
          chosen: row.chosen,
        }));
      return { name, actor, expectedPersonId: personId, pairs };
    });
    const positiveCases = cases.filter(
      ({ expectedPersonId }) => expectedPersonId !== null
    );
    const pairs = cases.flatMap((item) => item.pairs);
    const scored = pairs.flatMap(({ score, samePerson }) =>
      score === null ? [] : [{ samePerson, predicted: score >= scoreThreshold }]
    );
    return {
      mode,
      shortlistRecall: {
        found: positiveCases.filter((item) =>
          item.pairs.some((pair) => pair.samePerson)
        ).length,
        total: positiveCases.length,
      },
      judgeAccuracy: {
        scoreThreshold,
        correct: scored.filter((pair) => pair.predicted === pair.samePerson)
          .length,
        total: scored.length,
        positives: scored.filter((pair) => pair.samePerson).length,
        negatives: scored.filter((pair) => !pair.samePerson).length,
        failed: pairs.length - scored.length,
      },
      proposalAccuracy: {
        correct: cases.filter(
          ({ expectedPersonId, pairs: candidates }) =>
            candidates.every(({ score }) => score !== null) &&
            (expectedPersonId === null
              ? candidates.every(({ chosen }) => !chosen)
              : candidates.filter(({ chosen }) => chosen).length === 1 &&
                candidates.some(
                  ({ samePerson, chosen }) => samePerson && chosen
                ))
        ).length,
        total: cases.length,
      },
      cases,
    };
  });
