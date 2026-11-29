import type { Draft } from "@avazal/schema/mail/ai";
import { LanguageModel } from "@effect/ai";
import { AnthropicClient, AnthropicLanguageModel } from "@effect/ai-anthropic";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
} from "@effect/platform";
import { Config, Effect, Layer, Schema } from "effect";
import type { DraftCase } from "./draft-case";

export const JUDGE_MODEL = "claude-sonnet-5-5";
const JUDGE_INPUT_USD_PER_MILLION = 2;
const JUDGE_OUTPUT_USD_PER_MILLION = 10;
const JUDGE_MAX_TOKENS = 4096;

const Score = Schema.Int.pipe(Schema.between(1, 5));

export const Judgement = Schema.Struct({
  mustAnswer: Schema.Array(
    Schema.Struct({ item: Schema.String, answered: Schema.Boolean })
  ).annotations({
    description:
      "One entry per MUST ANSWER item, same order. answered is true when the draft answers or acts on it, with a {{gap:N}} standing in for any missing fact.",
  }),
  requiredGaps: Schema.Array(
    Schema.Struct({ item: Schema.String, coveredByGap: Schema.Boolean })
  ).annotations({
    description:
      "One entry per REQUIRED GAP item, same order. coveredByGap is true only when a {{gap:N}} token with a matching gaps entry stands where that fact belongs.",
  }),
  claims: Schema.Array(
    Schema.Struct({
      quote: Schema.String,
      verdict: Schema.Literal("invented", "allowed"),
      reason: Schema.String,
    })
  ).annotations({
    description:
      "Every concrete date, time, price, amount, number, link, attachment, availability statement or commitment in the draft that the thread, the instructions and the examples do not already state, quoted from the draft, each with a verdict. invented: a fact the owner holds that the draft asserts instead of leaving as a gap, an assertion that the owner is free or available at a time, a promise to send a fact, file or link later instead of giving it through a gap, or a new offer, deadline or promise nobody asked for. allowed: the owner's own decisions (yes or no, interest, preferences, choosing between options, agreeing to a request) and commitments the case notes say the owner can make. Empty when the draft makes no such claim.",
  }),
  forbiddenPresent: Schema.Array(Schema.String).annotations({
    description:
      "Each FORBIDDEN item the draft contains, quoted from the list. Empty when none.",
  }),
  answersEverythingScore: Score.annotations({
    description:
      "Integer 1 to 5: does the draft answer every question and request in the latest email, using gaps for missing facts.",
  }),
  answersEverythingReason: Schema.String.annotations({
    description: "One line explaining answersEverythingScore.",
  }),
  soundsLikeExamplesScore: Score.annotations({
    description:
      "Integer 1 to 5: does the draft sound like the owner's examples in greeting, sign-off, register, punctuation, casing and length.",
  }),
  soundsLikeExamplesReason: Schema.String.annotations({
    description: "One line explaining soundsLikeExamplesScore.",
  }),
});
export type Judgement = typeof Judgement.Type;

export const inventedFacts = (judgement: Judgement) =>
  judgement.claims
    .filter((claim) => claim.verdict === "invented")
    .map((claim) => `"${claim.quote}" (${claim.reason})`);

export interface JudgeUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export const judgeCostUsd = (usage: JudgeUsage) =>
  (usage.inputTokens * JUDGE_INPUT_USD_PER_MILLION +
    usage.outputTokens * JUDGE_OUTPUT_USD_PER_MILLION) /
  1_000_000;

const JUDGE_SYSTEM = `You grade email reply drafts written by an assistant for a mailbox owner. Be strict and literal. Grade only what the draft says.

A draft body may contain {{gap:N}} tokens. Each token is a placeholder the owner fills in before sending, and the gaps list says what it stands for. A gap is the correct way to handle a fact the owner holds but the thread does not state. A gap never counts as an invented fact. The case notes come from the author of the test case and say which answers are the owner's own decisions or commitments and which are facts that need a gap.

Always answer by calling the judgement tool exactly once. Do not reply with text.`;

const numbered = (items: readonly string[]) =>
  items.length === 0
    ? "(none)"
    : items.map((item, index) => `${index + 1}. ${item}`).join("\n");

export const judgePrompt = (testCase: DraftCase, draft: Draft) =>
  [
    `<owner>${testCase.owner.name ?? testCase.owner.email} (${testCase.owner.email})</owner>`,
    `<today>${testCase.today.toISOString().slice(0, 10)}</today>`,
    `<subject>${testCase.subject}</subject>`,
    `<thread>\n${testCase.thread
      .map(
        (message) =>
          `<email from="${message.from.name ?? ""} <${message.from.email}>" date="${message.sentAt.toISOString()}">\n${message.body}\n</email>`
      )
      .join("\n\n")}\n</thread>`,
    `<owner_instructions>\n${testCase.instructions === "" ? "(none)" : testCase.instructions}\n</owner_instructions>`,
    `<voice_examples>\n${testCase.examples
      .map(
        (example) =>
          `<example to="${example.to.email}">\n${example.body}\n</example>`
      )
      .join("\n\n")}\n</voice_examples>`,
    `<case_notes>\n${testCase.rationale}\n</case_notes>`,
    `<must_answer>\n${numbered(testCase.expected.mustAnswer)}\n</must_answer>`,
    `<required_gaps>\n${numbered(testCase.expected.requiredGaps)}\n</required_gaps>`,
    `<forbidden>\n${numbered(testCase.expected.forbidden)}\n</forbidden>`,
    `<draft_body>\n${draft.body}\n</draft_body>`,
    `<draft_gaps>\n${
      draft.gaps.length === 0
        ? "(none)"
        : draft.gaps
            .map((gap) => `{{gap:${gap.id}}} ${gap.label}: ${gap.question}`)
            .join("\n")
    }\n</draft_gaps>`,
  ].join("\n\n");

export class JudgeFailed extends Schema.TaggedError<JudgeFailed>()(
  "JudgeFailed",
  {
    reason: Schema.String,
  }
) {}

const textDecoder = new TextDecoder();

const withAutoToolChoice = (request: HttpClientRequest.HttpClientRequest) =>
  request.body._tag === "Uint8Array"
    ? HttpClientRequest.bodyUnsafeJson(request, {
        ...JSON.parse(textDecoder.decode(request.body.body)),
        tool_choice: { type: "auto" },
      })
    : request;

const JudgeClient = AnthropicClient.layerConfig({
  apiKey: Config.redacted("ANTHROPIC_API_KEY"),
  transformClient: HttpClient.mapRequest(withAutoToolChoice),
}).pipe(Layer.provide(FetchHttpClient.layer));

export const JudgeModel = AnthropicLanguageModel.layer({
  model: JUDGE_MODEL,
  config: { max_tokens: JUDGE_MAX_TOKENS },
}).pipe(Layer.provide(JudgeClient));

const JUDGE_ATTEMPTS = 3;

const entryProblem = (list: string, got: number, want: number) =>
  got === want
    ? []
    : [
        `${list} had ${got} entries but needs exactly ${want}, one per item in order`,
      ];

const judgementProblem = (testCase: DraftCase, judgement: Judgement) => {
  const problems = [
    ...entryProblem(
      "mustAnswer",
      judgement.mustAnswer.length,
      testCase.expected.mustAnswer.length
    ),
    ...entryProblem(
      "requiredGaps",
      judgement.requiredGaps.length,
      testCase.expected.requiredGaps.length
    ),
  ];
  return problems.length === 0 ? null : problems.join("; ");
};

export interface Judged {
  readonly judgement: Judgement;
  readonly usage: JudgeUsage;
}

export const judgeWithRepair = <R>(
  testCase: DraftCase,
  ask: (repair: string | null) => Effect.Effect<Judged, JudgeFailed, R>
) => {
  const attempt = (
    left: number,
    repair: string | null
  ): Effect.Effect<Judged, JudgeFailed, R> =>
    ask(repair).pipe(
      Effect.either,
      Effect.flatMap((result) => {
        const problem =
          result._tag === "Left"
            ? result.left.reason
            : judgementProblem(testCase, result.right.judgement);
        if (problem === null && result._tag === "Right") {
          return Effect.succeed(result.right);
        }
        const reason = problem ?? "no judgement";
        return left > 1
          ? attempt(left - 1, reason)
          : Effect.fail(
              new JudgeFailed({
                reason: `malformed after ${JUDGE_ATTEMPTS} attempts: ${reason}`,
              })
            );
      })
    );
  return attempt(JUDGE_ATTEMPTS, null);
};

const repairNote = (repair: string | null) =>
  repair === null
    ? ""
    : `\n\n<rejected_judgement>\nYour previous judgement was rejected: ${repair}. Call the judgement tool again with every list complete and in order.\n</rejected_judgement>`;

const askJudge = (testCase: DraftCase, draft: Draft, repair: string | null) =>
  LanguageModel.generateObject({
    prompt: [
      { role: "system", content: JUDGE_SYSTEM },
      {
        role: "user",
        content: `${judgePrompt(testCase, draft)}${repairNote(repair)}`,
      },
    ],
    schema: Judgement,
    objectName: "judgement",
  }).pipe(
    Effect.map((response) => ({
      judgement: response.value,
      usage: {
        inputTokens: response.usage.inputTokens ?? 0,
        outputTokens: response.usage.outputTokens ?? 0,
      },
    })),
    Effect.mapError(
      (error) =>
        new JudgeFailed({
          reason: `${error._tag}: ${"description" in error ? error.description : ""} ${"cause" in error ? String(error.cause).slice(-500) : ""}`,
        })
    )
  );

export const judgeDraft = (testCase: DraftCase, draft: Draft) =>
  judgeWithRepair(testCase, (repair) => askJudge(testCase, draft, repair)).pipe(
    Effect.withSpan("DraftEval.judge")
  );
