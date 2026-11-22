import { Probability } from "@avazal/schema/ai/probability";
import type {
  Classification,
  MessageRef,
} from "@avazal/schema/ambient/classification";
import type { AnswersOf } from "../../services/jev/jev";
import type { LABEL_QUESTIONS } from "./questions";

export const POLICY_VERSION = 1;
export const TYPE_AT_LEAST = 0.6;
const MIN_WORDS = 4;
const WORD = /\S+/g;

export type LabelAnswers = AnswersOf<typeof LABEL_QUESTIONS>;

const certain = Probability.make(1);
const unknown = Probability.make(0);

export const labelFrom = (
  message: MessageRef,
  answers: LabelAnswers,
  model: string
): Classification => {
  const { choice, probabilities } = answers.message_type;
  const typeP = probabilities[choice];
  return {
    message,
    type: typeP >= TYPE_AT_LEAST ? choice : "other",
    typeP,
    incidentP: answers.is_incident,
    asksActionP: answers.asks_action,
    source: "jev",
    model,
    policyVersion: POLICY_VERSION,
  };
};

export const ruleLabel = (message: MessageRef): Classification => ({
  message,
  type: "other",
  typeP: certain,
  source: "rule",
  policyVersion: POLICY_VERSION,
});

export const fallbackLabel = (message: MessageRef): Classification => ({
  message,
  type: "other",
  typeP: unknown,
  source: "fallback",
  policyVersion: POLICY_VERSION,
});

export const worthAsking = (text: string, fromApp: boolean) =>
  !fromApp &&
  ((text.match(WORD)?.length ?? 0) >= MIN_WORDS || text.includes("?"));
