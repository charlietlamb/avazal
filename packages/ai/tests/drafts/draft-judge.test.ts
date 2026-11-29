import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { DraftCaseFile } from "../../evals/draft-case";
import {
  type Judged,
  JudgeFailed,
  type Judgement,
  judgeWithRepair,
} from "../../evals/draft-judge";
import { type DraftResult, qualityBars } from "../../evals/draft-scorecard";

const cases = Schema.decodeUnknownSync(DraftCaseFile)(
  JSON.parse(
    readFileSync(
      join(import.meta.dir, "..", "..", "evals", "drafts", "cases.json"),
      "utf8"
    )
  )
);
const runway = cases.find((c) => c.id === "draft-25");
if (runway === undefined) {
  throw new Error("draft-25 is missing from the golden set");
}

const judgement = (gaps: number): Judgement => ({
  mustAnswer: runway.expected.mustAnswer.map((item) => ({
    item,
    answered: true,
  })),
  requiredGaps: runway.expected.requiredGaps
    .slice(0, gaps)
    .map((item) => ({ item, coveredByGap: true })),
  claims: [],
  forbiddenPresent: [],
  answersEverythingScore: 5,
  answersEverythingReason: "ok",
  soundsLikeExamplesScore: 5,
  soundsLikeExamplesReason: "ok",
});

const judged = (gaps: number): Judged => ({
  judgement: judgement(gaps),
  usage: { inputTokens: 1, outputTokens: 1 },
});

const scripted = (...replies: readonly (Judged | string)[]) => {
  const repairs: (string | null)[] = [];
  const ask = (repair: string | null) => {
    const reply = replies[repairs.length];
    repairs.push(repair);
    return typeof reply === "string" || reply === undefined
      ? Effect.fail(new JudgeFailed({ reason: reply ?? "unscripted" }))
      : Effect.succeed(reply);
  };
  return { ask, repairs };
};

describe("judgeWithRepair", () => {
  test("a judgement missing a required gap entry is asked again with the problem named", async () => {
    const judge = scripted(judged(0), judged(1));
    const result = await Effect.runPromise(judgeWithRepair(runway, judge.ask));
    expect(result.judgement.requiredGaps).toHaveLength(1);
    expect(judge.repairs[0]).toBeNull();
    expect(judge.repairs[1]).toContain("requiredGaps had 0 entries");
  });

  test("an undecodable judgement is retried", async () => {
    const judge = scripted("MalformedOutput: bad json", judged(1));
    const result = await Effect.runPromise(judgeWithRepair(runway, judge.ask));
    expect(result.judgement.requiredGaps).toHaveLength(1);
    expect(judge.repairs[1]).toContain("bad json");
  });

  test("after three malformed judgements the case fails as unjudged", async () => {
    const judge = scripted(judged(0), judged(0), judged(0), judged(1));
    const error = await Effect.runPromise(
      Effect.flip(judgeWithRepair(runway, judge.ask))
    );
    expect(error.reason).toContain("malformed after 3 attempts");
    expect(judge.repairs).toHaveLength(3);
  });
});

describe("qualityBars", () => {
  const result = (overrides: Partial<DraftResult>): DraftResult => ({
    attempts: 1,
    case: runway,
    costUsd: 0,
    judgeCostUsd: 0,
    judgeError: null,
    judgement: judgement(1),
    latencyMs: 1,
    outcome: {
      _tag: "Accepted",
      draft: { body: "Hi Priya,\n\n{{gap:1}}\n\nBest,\nSam", gaps: [] },
      model: "scripted",
      usage: { inputTokens: 0, outputTokens: 0 },
    },
    overturned: [],
    style: null,
    ...overrides,
  });
  const bar = (results: readonly DraftResult[], name: string) =>
    qualityBars(results).find((each) => each.name.startsWith(name));

  test("a judge failure is reported as unjudged, not as a missing gap", () => {
    const results = [
      result({}),
      result({ judgement: null, judgeError: "malformed after 3 attempts" }),
    ];
    expect(bar(results, "Required gaps present")).toMatchObject({
      pass: true,
      value: "100.0% (1/1)",
    });
    expect(bar(results, "Judge returned a valid verdict")?.pass).toBe(false);
  });
});
