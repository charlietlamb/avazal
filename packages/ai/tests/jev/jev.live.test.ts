import { expect, test } from "bun:test";
import { FetchHttpClient } from "@effect/platform";
import { Clock, Effect, Layer } from "effect";
import { loadClassifyCases } from "../../evals/load-cases";
import { fromPerson, needsReply } from "../../src/domain/questions";
import { jevState } from "../../src/domain/state";
import { Jev, JevLive, jevCostUsd } from "../../src/services/jev/jev";

type Range = readonly [number, number];

const PERSON: Range = [0.3, 1];
const REPLY: Range = [0.65, 1];
const NO_REPLY: Range = [0, 0.65];
const AUTOMATED: Range = [0, 0.3];
const ANY: Range = [0, 1];

const EXPECTED: Readonly<
  Record<string, { fromPerson: Range; needsReply: Range }>
> = {
  "nr-01-investor-metrics": { fromPerson: PERSON, needsReply: REPLY },
  "nr-04-prospect-pricing": { fromPerson: PERSON, needsReply: REPLY },
  "nr-09-customer-bug-eta": { fromPerson: PERSON, needsReply: REPLY },
  "nr-17-sister-dinner": { fromPerson: PERSON, needsReply: REPLY },
  "hard-12-spanish-question": { fromPerson: PERSON, needsReply: REPLY },
  "pnr-01-thanks": { fromPerson: PERSON, needsReply: NO_REPLY },
  "pnr-05-teammate-done": { fromPerson: PERSON, needsReply: NO_REPLY },
  "pnr-09-cofounder-ooo": { fromPerson: PERSON, needsReply: NO_REPLY },
  "hard-13-german-thanks": { fromPerson: PERSON, needsReply: NO_REPLY },
  "hard-01-ceo-letter-marketing": { fromPerson: AUTOMATED, needsReply: ANY },
};

const inRange = (value: number, [low, high]: Range) =>
  value >= low && value <= high;

test("Jev answers ten golden cases inside their expected probability ranges", async () => {
  const results = await Effect.runPromise(
    Effect.gen(function* () {
      const cases = (yield* loadClassifyCases).filter(
        (each) => each.id in EXPECTED
      );
      const jev = yield* Jev;
      return yield* Effect.forEach(
        cases,
        (testCase) =>
          Effect.gen(function* () {
            const started = yield* Clock.currentTimeMillis;
            const decision = yield* jev.decide(jevState(testCase.input), {
              from_person: fromPerson,
              needs_reply: needsReply,
            });
            return {
              id: testCase.id,
              fromPerson: decision.answers.from_person,
              needsReply: decision.answers.needs_reply,
              latencyMs: (yield* Clock.currentTimeMillis) - started,
              usage: decision.usage,
              model: decision.model,
            };
          }),
        { concurrency: 5 }
      );
    }).pipe(Effect.provide(JevLive.pipe(Layer.provide(FetchHttpClient.layer))))
  );

  for (const result of results) {
    console.log(
      `${result.id} from_person=${result.fromPerson.toFixed(3)} needs_reply=${result.needsReply.toFixed(3)} ${result.latencyMs}ms in=${result.usage.input_tokens} $${jevCostUsd(result.usage).toFixed(6)} ${result.model}`
    );
  }
  expect(results.map((result) => result.id).sort()).toEqual(
    Object.keys(EXPECTED).sort()
  );
  expect(
    results
      .filter((result) => {
        const expected = EXPECTED[result.id];
        return (
          expected === undefined ||
          !inRange(result.fromPerson, expected.fromPerson) ||
          !inRange(result.needsReply, expected.needsReply)
        );
      })
      .map((result) => result.id)
  ).toEqual([]);
}, 60_000);
