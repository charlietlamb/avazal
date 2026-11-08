import {
  Classification,
  type ClassificationSource,
  type LabelProbability,
  type Probability,
  type SenderOverride,
} from "@avazal/schema/mail/ai";
import { Effect, Option } from "effect";
import type { MessageFacts } from "../../domain/facts/facts";
import {
  type AskedLabel,
  type LabelOverrides,
  labelAssignments,
  labelProbabilities,
  labelQuestions,
  labelsToAsk,
} from "../../domain/labels/label-questions";
import { storedTab } from "../../domain/labels/tabs";
import { fromPerson, needsReply } from "../../domain/questions";
import { automatedRule } from "../../domain/rules";
import { jevState } from "../../domain/state";
import { Jev, type JevUsage } from "../jev/jev";

export interface ClassifyOptions {
  readonly labelOverrides: LabelOverrides;
  readonly labels: readonly AskedLabel[];
  readonly override: SenderOverride | null;
}

interface Answered {
  readonly answers: Readonly<Record<string, Probability>>;
  readonly model: string | null;
  readonly usage: JevUsage | null;
}

interface LabelOutcome extends Omit<Answered, "answers"> {
  readonly assignments: readonly LabelProbability[];
  readonly labels: readonly LabelProbability[];
}

interface ClassifyOutcome extends LabelOutcome {
  readonly classification: Classification;
}

type NoulQuestions = Readonly<Record<string, typeof fromPerson>>;

const NOTHING_ASKED: Answered = { answers: {}, model: null, usage: null };

const ask = (facts: MessageFacts, questions: NoulQuestions) =>
  Object.keys(questions).length === 0
    ? Effect.succeed(NOTHING_ASKED)
    : Effect.flatMap(Jev, (jev) => jev.decide(jevState(facts), questions)).pipe(
        Effect.map(
          ({ answers, model, usage }): Answered => ({ answers, model, usage })
        )
      );

const coreQuestions = (facts: MessageFacts): NoulQuestions =>
  facts.thread.ownerSentLast
    ? { from_person: fromPerson }
    : { from_person: fromPerson, needs_reply: needsReply };

const sourceOf = (
  facts: MessageFacts,
  override: SenderOverride | null
): ClassificationSource => {
  if (override !== null) {
    return "override";
  }
  return Option.isSome(automatedRule(facts)) ? "rule" : "jev";
};

const askableLabels = (
  source: ClassificationSource,
  options: ClassifyOptions
) =>
  source === "rule" || options.override?._tag === "SkipInbox"
    ? []
    : labelsToAsk(options.labels, options.labelOverrides);

const labelOutcome = (
  asked: readonly AskedLabel[],
  answered: Answered,
  overrides: LabelOverrides
): LabelOutcome => {
  const labels = labelProbabilities(asked, answered.answers);
  return {
    labels,
    assignments: labelAssignments(labels, overrides),
    model: answered.model,
    usage: answered.usage,
  };
};

const classifyQuestions = (
  facts: MessageFacts,
  source: ClassificationSource,
  asked: readonly AskedLabel[]
): NoulQuestions => ({
  ...(source === "jev" ? coreQuestions(facts) : {}),
  ...labelQuestions(asked),
});

export type ModelUse = "classify" | "labels";

export const needsModel = (
  facts: MessageFacts,
  options: ClassifyOptions,
  use: ModelUse
) => {
  const source = sourceOf(facts, options.override);
  const asked = askableLabels(source, options);
  const questions =
    use === "classify"
      ? classifyQuestions(facts, source, asked)
      : labelQuestions(asked);
  return Object.keys(questions).length > 0;
};

export const classifyFacts = (facts: MessageFacts, options: ClassifyOptions) =>
  Effect.gen(function* () {
    const source = sourceOf(facts, options.override);
    const asked = askableLabels(source, options);
    const answered = yield* ask(facts, classifyQuestions(facts, source, asked));
    const fromPersonAnswer = answered.answers.from_person ?? null;
    const needsReplyAnswer = answered.answers.needs_reply ?? null;
    const outcome = labelOutcome(asked, answered, options.labelOverrides);
    return {
      ...outcome,
      classification: new Classification({
        messageId: facts.messageId,
        tab: storedTab({
          override: options.override,
          automated: source === "rule",
          deliveryReport: facts.deliveryReport,
          fromPerson: fromPersonAnswer,
          needsReply: needsReplyAnswer,
        }),
        source,
        fromPerson: fromPersonAnswer,
        needsReply: needsReplyAnswer,
        labels: outcome.labels,
      }),
    } satisfies ClassifyOutcome;
  }).pipe(Effect.withSpan("Classifier.facts"));

export const classifyLabels = (facts: MessageFacts, options: ClassifyOptions) =>
  Effect.gen(function* () {
    const asked = askableLabels(sourceOf(facts, options.override), options);
    const answered = yield* ask(facts, labelQuestions(asked));
    return labelOutcome(asked, answered, options.labelOverrides);
  }).pipe(Effect.withSpan("Classifier.labels"));
