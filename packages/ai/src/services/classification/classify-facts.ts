import { Classification } from "@avazal/schema/mail/ai";
import { Effect } from "effect";
import { LABEL_QUESTIONS } from "../../domain/ambient/questions";
import type { MessageFacts } from "../../domain/facts/facts";
import { fromPerson, needsReply } from "../../domain/questions";
import { automatedRule } from "../../domain/rules";
import { jevState } from "../../domain/state";
import { tabOf } from "../../domain/tabs";
import { Jev } from "../jev/jev";

const questionsFor = (facts: MessageFacts, labels: typeof LABEL_QUESTIONS) => ({
  ...labels,
  from_person: fromPerson,
  ...(facts.thread.ownerSentLast ? {} : { needs_reply: needsReply }),
});

const ask = (facts: MessageFacts, labels: typeof LABEL_QUESTIONS) =>
  Effect.flatMap(Jev, (jev) =>
    jev.decide(jevState(facts), questionsFor(facts, labels))
  );

export const needsModel = (facts: MessageFacts) =>
  automatedRule(facts) === undefined;

export const classifyFacts = (
  facts: MessageFacts,
  labels: typeof LABEL_QUESTIONS = LABEL_QUESTIONS
) =>
  Effect.gen(function* () {
    const rule = automatedRule(facts);
    const decision =
      rule === undefined ? yield* ask(facts, labels) : undefined;
    const fromPersonAnswer = decision?.answers.from_person ?? null;
    const needsReplyAnswer = decision?.answers.needs_reply ?? null;
    return {
      classification: new Classification({
        messageId: facts.messageId,
        tab: tabOf({
          automated: rule !== undefined,
          fromPerson: fromPersonAnswer,
          needsReply: needsReplyAnswer,
        }),
        source: rule === undefined ? "jev" : "rule",
        fromPerson: fromPersonAnswer,
        needsReply: needsReplyAnswer,
      }),
      decision,
      model: decision?.model ?? null,
      rule,
      usage: decision?.usage ?? null,
    };
  }).pipe(Effect.withSpan("Classifier.facts"));
