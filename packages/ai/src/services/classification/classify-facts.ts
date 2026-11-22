import type { Probability } from "@avazal/schema/ai/probability";
import { Classification } from "@avazal/schema/mail/ai";
import { Effect } from "effect";
import type { MessageFacts } from "../../domain/facts/facts";
import { fromPerson, needsReply } from "../../domain/questions";
import { automatedRule } from "../../domain/rules";
import { jevState } from "../../domain/state";
import { tabOf } from "../../domain/tabs";
import { Jev, type JevUsage } from "../jev/jev";

interface Answered {
  readonly answers: Readonly<Record<string, Probability>>;
  readonly model: string | null;
  readonly usage: JevUsage | null;
}

const NOTHING_ASKED: Answered = { answers: {}, model: null, usage: null };

const questionsFor = (
  facts: MessageFacts
): Readonly<Record<string, typeof fromPerson>> =>
  facts.thread.ownerSentLast
    ? { from_person: fromPerson }
    : { from_person: fromPerson, needs_reply: needsReply };

const ask = (facts: MessageFacts) =>
  Effect.flatMap(Jev, (jev) =>
    jev.decide(jevState(facts), questionsFor(facts))
  );

export const needsModel = (facts: MessageFacts) =>
  automatedRule(facts) === undefined;

export const classifyFacts = (facts: MessageFacts) =>
  Effect.gen(function* () {
    const rule = automatedRule(facts);
    const { answers, model, usage }: Answered =
      rule === undefined ? yield* ask(facts) : NOTHING_ASKED;
    const fromPersonAnswer = answers.from_person ?? null;
    const needsReplyAnswer = answers.needs_reply ?? null;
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
      model,
      rule,
      usage,
    };
  }).pipe(Effect.withSpan("Classifier.facts"));
