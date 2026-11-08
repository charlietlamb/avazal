import type { Draft } from "@avazal/schema/mail/ai";
import { Effect, Either } from "effect";
import {
  type CheckSources,
  checkDraft,
  type DraftRule,
  MALFORMED_FEEDBACK,
  RULE_FEEDBACK,
} from "../../domain/drafts/check-draft";
import type { DraftRequest } from "../../domain/drafts/draft-request";
import { type DraftPrompt, retryPrompt } from "../../domain/prompts/prompt";
import { withOfferedTimes } from "../../domain/scheduling/offered-times";
import {
  type DraftGeneration,
  DraftModel,
  type DraftUsage,
} from "./draft-model";

type Attempt =
  | { readonly _tag: "Accepted"; readonly generation: DraftGeneration }
  | {
      readonly _tag: "Rejected";
      readonly generation: DraftGeneration;
      readonly rule: DraftRule;
    }
  | { readonly _tag: "Malformed"; readonly model: string };

export type DraftOutcome =
  | {
      readonly _tag: "Accepted";
      readonly draft: Draft;
      readonly model: string;
      readonly usage: DraftUsage;
    }
  | {
      readonly _tag: "Failed";
      readonly model: string;
      readonly reason: string;
      readonly usage: DraftUsage;
    };

const attempt = (prompt: DraftPrompt, sources: CheckSources) =>
  Effect.flatMap(DraftModel, (model) => model.generate(prompt)).pipe(
    Effect.map((generation) => ({
      ...generation,
      draft: withOfferedTimes(generation.draft, sources.offeredTimes),
    })),
    Effect.map(
      (generation): Attempt =>
        Either.match(checkDraft(generation.draft, sources), {
          onLeft: ({ rule }) => ({ _tag: "Rejected", generation, rule }),
          onRight: () => ({ _tag: "Accepted", generation }),
        })
    ),
    Effect.catchTag("DraftMalformed", ({ model }) =>
      Effect.succeed<Attempt>({ _tag: "Malformed", model })
    )
  );

const feedbackFor = (failed: Attempt) =>
  failed._tag === "Rejected" ? RULE_FEEDBACK[failed.rule] : MALFORMED_FEEDBACK;

const reasonFor = (failed: Attempt) =>
  failed._tag === "Rejected" ? `check:${failed.rule}` : "malformed_output";

const totalUsage = (attempts: readonly Attempt[]): DraftUsage =>
  attempts.reduce(
    (sum, each) =>
      each._tag === "Malformed"
        ? sum
        : {
            inputTokens: sum.inputTokens + each.generation.usage.inputTokens,
            outputTokens: sum.outputTokens + each.generation.usage.outputTokens,
          },
    { inputTokens: 0, outputTokens: 0 }
  );

const modelOf = (each: Attempt) =>
  each._tag === "Malformed" ? each.model : each.generation.model;

export const generateChecked = ({ prompt, sources }: DraftRequest) =>
  Effect.gen(function* () {
    const first = yield* attempt(prompt, sources);
    const final =
      first._tag === "Accepted"
        ? first
        : yield* attempt(retryPrompt(prompt, feedbackFor(first)), sources);
    const attempts = first === final ? [first] : [first, final];
    const usage = totalUsage(attempts);
    return final._tag === "Accepted"
      ? ({
          _tag: "Accepted",
          draft: final.generation.draft,
          model: final.generation.model,
          usage,
        } satisfies DraftOutcome)
      : ({
          _tag: "Failed",
          reason: reasonFor(final),
          model: modelOf(final),
          usage,
        } satisfies DraftOutcome);
  }).pipe(Effect.withSpan("DraftReply.generateChecked"));
