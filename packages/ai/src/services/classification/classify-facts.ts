import { Jev, type JevDecision, type JevError } from "@avazal/jev/jev";
import { automatedRule } from "@avazal/mail-rules/automated";
import type { Probability } from "@avazal/schema/ai/probability";
import { Classification } from "@avazal/schema/mail/ai";
import { Effect } from "effect";
import { ambientQuestions } from "../../domain/ambient/questions";
import type { MessageFacts } from "../../domain/facts/facts";
import { fromPerson, needsReply } from "../../domain/questions";
import { jevState } from "../../domain/state";
import { tabOf } from "../../domain/tabs";

const baseQuestions = (
  topics: readonly string[],
  prompts: readonly string[]
) => ({
  ...ambientQuestions(topics, prompts),
  from_person: fromPerson,
});

type MailDecision = JevDecision<ReturnType<typeof baseQuestions>>;

interface Asked {
  readonly decision: MailDecision;
  readonly needsReply: Probability | null;
}

const ask = (
  facts: MessageFacts,
  topics: readonly string[],
  prompts: readonly string[]
) =>
  Effect.flatMap(Jev, (jev): Effect.Effect<Asked, JevError> => {
    const questions = baseQuestions(topics, prompts);
    const state = jevState(facts);
    return facts.thread.ownerSentLast
      ? Effect.map(jev.ask(questions, state), (decision) => ({
          decision,
          needsReply: null,
        }))
      : Effect.map(
          jev.ask({ ...questions, needs_reply: needsReply }, state),
          (decision) => ({
            decision,
            needsReply: decision.answers.needs_reply,
          })
        );
  }).pipe(Effect.annotateLogs({ meter: "classify" }));

export const needsModel = (facts: MessageFacts) =>
  automatedRule(facts) === undefined;

export const classifyFacts = (
  facts: MessageFacts,
  topics: readonly string[] = [],
  prompts: readonly string[] = []
) =>
  Effect.gen(function* () {
    const rule = automatedRule(facts);
    const asked =
      rule === undefined ? yield* ask(facts, topics, prompts) : undefined;
    const decision = asked?.decision;
    const fromPersonAnswer = decision?.answers.from_person ?? null;
    const needsReplyAnswer = asked?.needsReply ?? null;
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
