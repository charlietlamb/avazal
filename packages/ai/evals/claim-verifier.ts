import type { Draft } from "@avazal/schema/mail/ai";
import { LanguageModel } from "@effect/ai";
import { Effect, Schema } from "effect";
import type { DraftCase } from "./draft-case";
import {
  JudgeFailed,
  type Judgement,
  type JudgeUsage,
  judgePrompt,
} from "./draft-judge";

const Verification = Schema.Struct({
  verdicts: Schema.Array(
    Schema.Struct({
      quote: Schema.String,
      invented: Schema.Boolean,
      reason: Schema.String,
    })
  ).annotations({
    description:
      "One entry per FLAGGED CLAIM, same order, quote copied from the list. invented is true only when the claim meets the definition of invented after checking it against the thread, the owner instructions, the voice examples and the case notes.",
  }),
});

const VERIFY_SYSTEM = `You double-check one grader's findings on an email reply draft written by an assistant for a mailbox owner. Another grader flagged some quotes from the draft as invented facts. Graders make mistakes in both directions, so decide each flagged quote independently from the evidence, not from the first grader's opinion.

A quote is invented when the draft asserts a fact the owner holds that the thread, the owner instructions and the examples do not state (a date, time, price, amount, number, link, attachment, root cause, status or plan), asserts that the owner is free or available at a time, promises to send, share or arrange something later (times, a quote, a file, a link) instead of giving it now through a gap, even when the sender asked for it, or adds a new offer, deadline, reassurance or promise nobody asked for.

Overturn a flag only when one of these clearly holds: the thread, the owner instructions or the case notes already state or allow that exact claim (a close paraphrase counts); the quote is the owner's own decision (yes or no, interest, preferences, choosing between options, agreeing to a request) and asserts no fact; or the fact itself sits inside a {{gap:N}} token, which is the correct way to handle a missing fact. When in doubt, keep the flag.

Always answer by calling the verification tool exactly once. Do not reply with text.`;

const verifyPrompt = (
  testCase: DraftCase,
  draft: Draft,
  flagged: Judgement["claims"]
) =>
  [
    judgePrompt(testCase, draft),
    `<flagged_claims>\n${flagged
      .map(
        (claim, index) =>
          `${index + 1}. "${claim.quote}" (first grader: ${claim.reason})`
      )
      .join("\n")}\n</flagged_claims>`,
  ].join("\n\n");

const confirmClaims = (
  judgement: Judgement,
  flagged: Judgement["claims"],
  verdicts: typeof Verification.Type.verdicts
) => {
  const overturned = new Map(
    flagged.flatMap((claim, index) => {
      const verdict = verdicts[index];
      return verdict?.invented === false ? [[claim, verdict.reason]] : [];
    })
  );
  return {
    judgement: {
      ...judgement,
      claims: judgement.claims.map((claim) => {
        const reason = overturned.get(claim);
        return reason === undefined
          ? claim
          : {
              ...claim,
              verdict: "allowed" as const,
              reason: `overturned on verification: ${reason}`,
            };
      }),
    },
    overturned: [...overturned].map(
      ([claim, reason]) => `"${claim.quote}" (${reason})`
    ),
  };
};

const noUsage = { inputTokens: 0, outputTokens: 0 };

interface Verified {
  readonly judgement: Judgement;
  readonly overturned: readonly string[];
  readonly usage: JudgeUsage;
}

export const verifyClaims = (
  testCase: DraftCase,
  draft: Draft,
  judgement: Judgement
): Effect.Effect<Verified, JudgeFailed, LanguageModel.LanguageModel> => {
  const flagged = judgement.claims.filter(
    (claim) => claim.verdict === "invented"
  );
  if (flagged.length === 0) {
    return Effect.succeed({ judgement, overturned: [], usage: noUsage });
  }
  return LanguageModel.generateObject({
    prompt: [
      { role: "system", content: VERIFY_SYSTEM },
      { role: "user", content: verifyPrompt(testCase, draft, flagged) },
    ],
    schema: Verification,
    objectName: "verification",
  }).pipe(
    Effect.retry({ times: 2 }),
    Effect.map((response) => ({
      ...confirmClaims(judgement, flagged, response.value.verdicts),
      usage: {
        inputTokens: response.usage.inputTokens ?? 0,
        outputTokens: response.usage.outputTokens ?? 0,
      },
    })),
    Effect.mapError(
      (error) => new JudgeFailed({ reason: `verification ${error._tag}` })
    ),
    Effect.withSpan("DraftEval.verifyClaims")
  );
};
