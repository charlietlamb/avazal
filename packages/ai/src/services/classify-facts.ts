import {
  Classification,
  type ClassificationSource,
  type SenderOverride,
} from "@avazal/schema/mail-ai";
import { Effect, Option } from "effect";
import type { MessageFacts } from "../domain/facts";
import { fromPerson, needsReply } from "../domain/questions";
import { automatedRule } from "../domain/rules";
import { jevState } from "../domain/state";
import { storedTab } from "../domain/tabs";
import { Jev, type JevUsage } from "./jev";

export interface ClassifyOptions {
  readonly override: SenderOverride | null;
}

export interface ClassifyOutcome {
  readonly classification: Classification;
  readonly model: string | null;
  readonly usage: JevUsage | null;
}

const askJev = (facts: MessageFacts) =>
  Effect.gen(function* () {
    const jev = yield* Jev;
    const state = jevState(facts);
    if (facts.thread.ownerSentLast) {
      const decision = yield* jev.decide(state, { from_person: fromPerson });
      return {
        model: decision.model,
        usage: decision.usage,
        fromPerson: decision.answers.from_person,
        needsReply: null,
      };
    }
    const decision = yield* jev.decide(state, {
      from_person: fromPerson,
      needs_reply: needsReply,
    });
    return {
      model: decision.model,
      usage: decision.usage,
      fromPerson: decision.answers.from_person,
      needsReply: decision.answers.needs_reply,
    };
  });

const sourceOf = (
  override: SenderOverride | null,
  automated: boolean
): ClassificationSource => {
  if (override !== null) {
    return "override";
  }
  return automated ? "rule" : "jev";
};

export const classifyFacts = (facts: MessageFacts, options: ClassifyOptions) =>
  Effect.gen(function* () {
    const automated = Option.isSome(automatedRule(facts));
    const source = sourceOf(options.override, automated);
    const answered = source === "jev" ? yield* askJev(facts) : null;
    const fromPersonAnswer = answered?.fromPerson ?? null;
    const needsReplyAnswer = answered?.needsReply ?? null;
    return {
      classification: new Classification({
        messageId: facts.messageId,
        tab: storedTab({
          override: options.override,
          automated,
          fromPerson: fromPersonAnswer,
          needsReply: needsReplyAnswer,
        }),
        source,
        fromPerson: fromPersonAnswer,
        needsReply: needsReplyAnswer,
      }),
      model: answered?.model ?? null,
      usage: answered?.usage ?? null,
    } satisfies ClassifyOutcome;
  }).pipe(Effect.withSpan("Classify.facts"));
