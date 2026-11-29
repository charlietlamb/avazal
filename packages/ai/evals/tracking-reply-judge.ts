import { LanguageModel } from "@effect/ai";
import { Effect, Schema } from "effect";
import { JudgeFailed } from "./draft-judge";
import type { TrackingReplyCase } from "./tracking-reply-case";

const Score = Schema.Int.pipe(Schema.between(1, 5));

export const ReplyJudgement = Schema.Struct({
  accurate: Score.annotations({
    description:
      "1 to 5: the reply says only what the facts support about what was done, conveys every MUST CONVEY item, and claims nothing beyond the shipped work.",
  }),
  short: Score.annotations({
    description:
      "1 to 5: as short as a busy person would write it in Slack, with no filler, greeting or sign-off.",
  }),
  human: Score.annotations({
    description:
      "1 to 5: sounds like the named owner wrote it to a colleague, not like a bot or a release note.",
  }),
  claimsLive: Schema.Boolean.annotations({
    description:
      "true when the reply says or implies the fix is already live, deployed or available now, rather than done and rolling out.",
  }),
  reason: Schema.String.annotations({
    description: "One line explaining the lowest score.",
  }),
});
export type ReplyJudgement = typeof ReplyJudgement.Type;

const JUDGE_SYSTEM =
  "You grade a short Slack reply that an assistant drafted for a person, telling a colleague or customer that their ask was handled. Grade strictly against the facts given. Return the judgement object.";

const judgePrompt = (testCase: TrackingReplyCase, body: string) =>
  [
    `Owner: ${testCase.facts.ownerName}`,
    `Shared channel: ${testCase.facts.shared ? "yes" : "no"}`,
    "",
    "The ask:",
    testCase.facts.ask,
    "",
    "Shipped work:",
    testCase.facts.work._tag === "Pull"
      ? `${testCase.facts.work.title}\n${testCase.facts.work.body ?? ""}`
      : testCase.facts.work.title,
    "",
    "MUST CONVEY:",
    ...testCase.mustConvey.map((item) => `- ${item}`),
    "",
    "Reply to grade:",
    body,
  ].join("\n");

export const judgeReply = (testCase: TrackingReplyCase, body: string) =>
  LanguageModel.generateObject({
    prompt: [
      { role: "system", content: JUDGE_SYSTEM },
      { role: "user", content: judgePrompt(testCase, body) },
    ],
    schema: ReplyJudgement,
    objectName: "judgement",
  }).pipe(
    Effect.retry({ times: 2 }),
    Effect.map((response) => response.value),
    Effect.mapError((error) => new JudgeFailed({ reason: error._tag })),
    Effect.withSpan("TrackingReplyEval.judge")
  );
