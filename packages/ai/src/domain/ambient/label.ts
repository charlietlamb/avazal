import { Probability } from "@avazal/schema/ai/probability";
import {
  AMBIENT_POLICY_VERSION,
  type Classification,
  type MessageRef,
  type MessageType,
} from "@avazal/schema/ambient/classification";
import { answeredTopics } from "./questions";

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

const TYPE_THRESHOLD = 0.6;
const MIN_WORDS = 4;
const WORD = /\S+/g;

export const asksModel = (text: string) =>
  text.includes("?") || (text.match(WORD)?.length ?? 0) >= MIN_WORDS;

const ruleLabel = (message: MessageRef): Classification => ({
  message,
  type: "other",
  typeP: Probability.make(1),
  source: "rule",
  policyVersion: AMBIENT_POLICY_VERSION,
});

export const fallbackLabel = (message: MessageRef): Classification => ({
  message,
  type: "other",
  typeP: Probability.make(0),
  source: "fallback",
  policyVersion: AMBIENT_POLICY_VERSION,
});

const labelOf = (
  message: MessageRef,
  { answers, model }: AmbientDecision
): Classification => {
  const { choice, probabilities } = answers.message_type;
  const typeP = probabilities[choice];
  return {
    message,
    type: typeP >= TYPE_THRESHOLD ? choice : "other",
    typeP,
    incidentP: answers.is_incident,
    asksActionP: answers.asks_action,
    source: "jev",
    model,
    policyVersion: AMBIENT_POLICY_VERSION,
  };
};

export const decidedLabel = (
  message: MessageRef,
  decision: AmbientDecision | undefined,
  topics: readonly string[]
) =>
  decision === undefined
    ? { label: ruleLabel(message), about: [] }
    : {
        label: labelOf(message, decision),
        about: answeredTopics(topics, decision.answers),
      };
