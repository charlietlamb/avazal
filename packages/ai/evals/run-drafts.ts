import { Clock, Config, Effect, Layer, Ref } from "effect";
import { generateChecked } from "../src/services/draft-attempts";
import { DraftModel, DraftModelLive } from "../src/services/draft-model";
import { verifyClaims } from "./claim-verifier";
import type { DraftCase } from "./draft-case";
import { draftInput } from "./draft-input";
import {
  JUDGE_MODEL,
  JudgeModel,
  judgeCostUsd,
  judgeDraft,
} from "./draft-judge";
import { draftReport } from "./draft-report";
import { type DraftResult, perfBars, qualityBars } from "./draft-scorecard";
import { checkStyle } from "./draft-style";
import { loadDraftCases } from "./load-cases";
import { printBars, writeReport } from "./report";

const CONCURRENCY = 4;
const HAIKU_INPUT_USD_PER_MILLION = 0.1;
const HAIKU_OUTPUT_USD_PER_MILLION = 0.5;

const draftCostUsd = (usage: { inputTokens: number; outputTokens: number }) =>
  (usage.inputTokens * HAIKU_INPUT_USD_PER_MILLION +
    usage.outputTokens * HAIKU_OUTPUT_USD_PER_MILLION) /
  1_000_000;

const latestSenderName = (testCase: DraftCase) => {
  const owner = testCase.owner.email.toLowerCase();
  const sender = testCase.thread.findLast(
    (message) => message.from.email.toLowerCase() !== owner
  )?.from;
  return sender?.name ?? sender?.email ?? "";
};

const countingModel = (calls: Ref.Ref<number>) =>
  Effect.map(DraftModel, (model) =>
    Layer.succeed(
      DraftModel,
      DraftModel.of({
        classifyAcceptance: model.classifyAcceptance,
        extractMeeting: model.extractMeeting,
        generate: (prompt) =>
          Effect.zipRight(
            Ref.update(calls, (n) => n + 1),
            model.generate(prompt)
          ),
      })
    )
  );

const generate = (testCase: DraftCase) =>
  Effect.gen(function* () {
    const input = draftInput(testCase);
    const calls = yield* Ref.make(0);
    const model = yield* countingModel(calls);
    const started = yield* Clock.currentTimeMillis;
    const outcome = yield* generateChecked(input.prompt, input.sources).pipe(
      Effect.provide(model)
    );
    const finished = yield* Clock.currentTimeMillis;
    return {
      outcome,
      attempts: yield* Ref.get(calls),
      latencyMs: finished - started,
      ownerName: input.sources.ownerName,
    };
  });

const runCase = (testCase: DraftCase) =>
  Effect.gen(function* () {
    const generated = yield* generate(testCase);
    const { outcome } = generated;
    const base = {
      case: testCase,
      outcome,
      attempts: generated.attempts,
      latencyMs: generated.latencyMs,
      costUsd: draftCostUsd(outcome.usage),
    };
    if (outcome._tag === "Failed") {
      return {
        ...base,
        style: null,
        judgement: null,
        judgeError: null,
        judgeCostUsd: 0,
        overturned: [],
      } satisfies DraftResult;
    }
    const style = checkStyle(
      { body: outcome.draft.body, recipient: latestSenderName(testCase) },
      testCase.examples.map((example) => ({
        body: example.body,
        recipient: example.to.name ?? example.to.email,
      })),
      generated.ownerName
    );
    return yield* judgeDraft(testCase, outcome.draft).pipe(
      Effect.flatMap((judged) =>
        Effect.map(
          verifyClaims(testCase, outcome.draft, judged.judgement),
          (verified): DraftResult => ({
            ...base,
            style,
            judgement: verified.judgement,
            judgeError: null,
            judgeCostUsd:
              judgeCostUsd(judged.usage) + judgeCostUsd(verified.usage),
            overturned: verified.overturned,
          })
        )
      ),
      Effect.catchTag("JudgeFailed", ({ reason }) =>
        Effect.succeed<DraftResult>({
          ...base,
          style,
          judgement: null,
          judgeError: reason,
          judgeCostUsd: 0,
          overturned: [],
        })
      )
    );
  }).pipe(Effect.annotateLogs({ caseId: testCase.id }));

const selectedCases = (cases: readonly DraftCase[]) =>
  Config.string("DRAFT_EVAL_CASES").pipe(
    Config.withDefault(""),
    Effect.map((value) => value.split(",").filter((id) => id !== "")),
    Effect.map((only) =>
      only.length === 0
        ? cases
        : cases.filter((testCase) => only.includes(testCase.id))
    )
  );

const program = Effect.gen(function* () {
  const cases = yield* selectedCases(yield* loadDraftCases);
  const results = yield* Effect.forEach(cases, runCase, {
    concurrency: CONCURRENCY,
  });
  const quality = qualityBars(results);
  const perf = perfBars(results);
  yield* printBars("Draft golden set", quality);
  yield* printBars("Perf and cost", perf);
  const draftModel = results[0]?.outcome.model ?? "unknown";
  yield* writeReport(
    "drafts",
    draftReport({ results, quality, perf, draftModel, judgeModel: JUDGE_MODEL })
  );
  if ([...quality, ...perf].some((bar) => !bar.pass)) {
    process.exitCode = 1;
  }
});

program.pipe(
  Effect.provide(Layer.merge(DraftModelLive, JudgeModel)),
  Effect.runPromise
);
