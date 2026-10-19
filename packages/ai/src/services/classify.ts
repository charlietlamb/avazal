import { SecretBox, type SecretBoxError } from "@avazal/auth/secret-box";
import type { MailAccountId } from "@avazal/mail/account";
import type { MailMessageId } from "@avazal/mail/events";
import { Clock, Context, Effect, Layer } from "effect";
import { parseAddress } from "../domain/address";
import { EARLIER_MESSAGES } from "../domain/state";
import { isFromOwner, toMessageFacts } from "../domain/stored-facts";
import { standsWithoutOverride } from "../domain/supersedes";
import { AiStore, type LoadedFacts } from "../repositories/ai-store";
import { classifyFacts } from "./classify-facts";
import { Jev, type JevError } from "./jev";

export type ClassifyResult = "classified" | "unchanged" | "skipped";

export interface ClassifierShape {
  readonly classify: (
    accountId: MailAccountId,
    messageId: MailMessageId
  ) => Effect.Effect<ClassifyResult, JevError | SecretBoxError>;
}

export class Classifier extends Context.Tag("@avazal/ai/Classifier")<
  Classifier,
  ClassifierShape
>() {}

const relevantMessages = (loaded: LoadedFacts) => {
  const position = loaded.thread.findIndex(
    (message) => message.id === loaded.message.id
  );
  return loaded.thread.slice(
    Math.max(position - EARLIER_MESSAGES, 0),
    position + 1
  );
};

export const ClassifierLive = Layer.effect(
  Classifier,
  Effect.gen(function* () {
    const store = yield* AiStore;
    const box = yield* SecretBox;
    const jev = yield* Jev;

    const openTexts = (loaded: LoadedFacts) =>
      Effect.forEach(
        relevantMessages(loaded).flatMap((message) =>
          message.sealedText === null
            ? []
            : [{ id: message.id, sealed: message.sealedText }]
        ),
        ({ id, sealed }) =>
          Effect.map(box.open(sealed), (text) => [id, text] as const)
      ).pipe(Effect.map((pairs) => new Map(pairs)));

    const classify = (accountId: MailAccountId, messageId: MailMessageId) =>
      Effect.gen(function* () {
        const loaded = yield* store.facts(accountId, messageId);
        if (!loaded || isFromOwner(loaded.message)) {
          return "skipped" as const;
        }
        const senderEmail = parseAddress(loaded.message.fromAddress).email;
        const override = yield* store.override(accountId, senderEmail);
        if (
          override === null &&
          standsWithoutOverride(yield* store.classification(messageId))
        ) {
          return "unchanged" as const;
        }
        const facts = toMessageFacts({
          message: loaded.message,
          owner: loaded.owner,
          sentToSender: loaded.sentToSender,
          thread: loaded.thread,
          texts: yield* openTexts(loaded),
        });
        const outcome = yield* classifyFacts(facts, { override });
        const written = yield* store.writeClassification({
          accountId,
          organizationId: loaded.organizationId,
          threadId: loaded.threadId,
          classification: outcome.classification,
          model: outcome.model,
          now: new Date(yield* Clock.currentTimeMillis),
        });
        yield* Effect.logInfo("message classified").pipe(
          Effect.annotateLogs({
            source: outcome.classification.source,
            tab: outcome.classification.tab,
            written,
            inputTokens: outcome.usage?.input_tokens ?? 0,
          })
        );
        return written ? ("classified" as const) : ("unchanged" as const);
      }).pipe(
        Effect.provideService(Jev, jev),
        Effect.withSpan("Classifier.classify"),
        Effect.annotateLogs({ accountId, messageId })
      );

    return Classifier.of({ classify });
  })
);
