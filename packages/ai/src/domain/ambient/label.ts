import type { Shortlisted } from "@avazal/ambient/domain/triggers/item-match";
import { aboutOf, promptOf } from "@avazal/ambient/domain/triggers/match";
import type { Candidates } from "@avazal/ambient/services/labels";
import { Probability } from "@avazal/schema/ai/probability";
import type {
  Classification,
  LabelAnswers,
  MessageRef,
  MessageType,
} from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr, Predicate } from "effect";
import { itemVerdicts, promptAnswers, topicAnswers } from "./questions";

interface AmbientAnswers {
  readonly asks_action: Probability;
  readonly is_incident: Probability;
  readonly message_type: {
    readonly choice: MessageType;
    readonly probabilities: Readonly<Record<MessageType, Probability>>;
  };
}

export interface AmbientDecision {
  readonly answers: AmbientAnswers & Readonly<Record<string, unknown>>;
  readonly model: string;
}

export interface Decided {
  readonly answers?: LabelAnswers;
  readonly label: Classification;
}

const MIN_WORDS = 4;
const WORD = /\S+/g;
const SPOKEN = /[\p{L}\p{N}]/u;
const SHORTCODE = /:[\w+-]+:/g;
const { thresholds, version } = DEFAULT_AMBIENT_POLICY;

export const asksModel = (text: string, conversational: boolean) =>
  text.includes("?") ||
  (text.match(WORD)?.length ?? 0) >= MIN_WORDS ||
  (conversational && SPOKEN.test(text.replace(SHORTCODE, "")));

const ruleLabel = (message: MessageRef): Classification => ({
  message,
  type: "other",
  typeP: Probability.make(1),
  source: "rule",
  policyVersion: version,
});

export const fallbackLabel = (message: MessageRef): Classification => ({
  message,
  type: "other",
  typeP: Probability.make(0),
  source: "fallback",
  policyVersion: version,
});

const labelOf = (
  message: MessageRef,
  { answers, model }: AmbientDecision
): Classification => {
  const { choice, probabilities } = answers.message_type;
  const typeP = probabilities[choice];
  return {
    message,
    type: typeP >= thresholds.type ? choice : "other",
    typeP,
    incidentP: answers.is_incident,
    asksActionP: answers.asks_action,
    source: "jev",
    model,
    policyVersion: version,
  };
};

const triggerAnswers = (
  triggers: readonly Trigger[],
  byTopic: Readonly<Record<string, Probability>>,
  byPrompt: Readonly<Record<string, Probability>>
): Readonly<Record<string, Probability>> =>
  Object.fromEntries(
    triggers.flatMap((trigger) => {
      const answered = [
        ...aboutOf(trigger).map((topic) => byTopic[topic]),
        ...promptOf(trigger).map((prompt) => byPrompt[prompt]),
      ];
      return Arr.isNonEmptyReadonlyArray(answered) &&
        answered.every(Predicate.isNotUndefined)
        ? [[trigger.id, Probability.make(Math.min(...answered))]]
        : [];
    })
  );

export const decidedLabel = (
  message: MessageRef,
  decision: AmbientDecision | undefined,
  { prompts, topics, triggers }: Candidates,
  items: readonly Shortlisted[] = []
): Decided =>
  decision === undefined
    ? { label: ruleLabel(message) }
    : {
        label: labelOf(message, decision),
        answers: {
          messageType: decision.answers.message_type.probabilities,
          about: triggerAnswers(
            triggers,
            topicAnswers(topics, decision.answers),
            promptAnswers(prompts, decision.answers)
          ),
          ...(items.length === 0
            ? {}
            : { items: itemVerdicts(items, decision.answers) }),
        },
      };
