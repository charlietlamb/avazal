import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { trackingReplyCases } from "../../evals/suites/tracking-reply";
import type { ReplyJudgement } from "../../evals/tracking-reply-judge";
import {
  type TrackingReplyResult,
  trackingReplyBars,
} from "../../evals/tracking-reply-scorecard";

const cases = await Effect.runPromise(trackingReplyCases);

const good: ReplyJudgement = {
  accurate: 5,
  short: 4,
  human: 4,
  claimsLive: false,
  reason: "",
};

const result = (
  index: number,
  overrides: Partial<TrackingReplyResult> = {}
): TrackingReplyResult => {
  const testCase = cases[index];
  if (testCase === undefined) {
    throw new Error(`no case ${index}`);
  }
  return {
    case: testCase,
    body: "Fixed, rolling out now.",
    failure: null,
    judgement: good,
    leaked: false,
    ...overrides,
  };
};

const failing = (results: readonly TrackingReplyResult[]) =>
  trackingReplyBars(results)
    .filter((bar) => !bar.pass)
    .map((bar) => bar.name);

describe("tracking-reply suite", () => {
  test("has 20 fixture asks with unique ids, half in shared channels", () => {
    expect(cases).toHaveLength(20);
    expect(new Set(cases.map(({ id }) => id)).size).toBe(20);
    expect(cases.filter(({ facts }) => facts.shared)).toHaveLength(10);
    expect(cases.every(({ mustConvey }) => mustConvey.length > 0)).toBe(true);
  });

  test("every bar passes for clean, well-judged drafts", () => {
    expect(failing(cases.map((_, index) => result(index)))).toEqual([]);
  });

  test("one leaked internal link in a shared channel fails the leak bar", () => {
    const sharedIndex = cases.findIndex(({ facts }) => facts.shared);
    const results = cases.map((_, index) =>
      index === sharedIndex ? result(index, { leaked: true }) : result(index)
    );
    expect(failing(results)).toEqual(["internal links in shared channels"]);
  });

  test("a reply judged as claiming it's live fails that bar", () => {
    const results = cases.map((_, index) =>
      index === 0
        ? result(index, { judgement: { ...good, claimsLive: true } })
        : result(index)
    );
    expect(failing(results)).toEqual(["claims it is live"]);
  });

  test("two failed drafts out of 20 fail the drafted bar", () => {
    const results = cases.map((_, index) =>
      index < 2
        ? result(index, { body: null, failure: "x", judgement: null })
        : result(index)
    );
    expect(failing(results)).toEqual(["drafted"]);
  });

  test("with no judgements the judged bars fail rather than pass vacuously", () => {
    expect(
      failing(cases.map((_, index) => result(index, { judgement: null })))
    ).toEqual([
      "claims it is live",
      "accurate",
      "short",
      "sounds like a person",
    ]);
  });
});
