import { SecretBox, type SecretBoxError } from "@avazal/auth/secret-box";
import type { Transient } from "@avazal/mail/errors";
import type { SenderOverride } from "@avazal/schema/mail-ai";
import { Clock, Context, Effect, Layer } from "effect";
import { parseAddress } from "../domain/address";
import type { ClassifyJob } from "../domain/jobs";
import { isFromOwner } from "../domain/stored-facts";
import { standsWithoutOverride } from "../domain/supersedes";
import { AiStore, type LoadedFacts } from "../repositories/ai-store";
import { LabelStore } from "../repositories/label-store";
import {
  type ClassifyOptions,
  classifyFacts,
  classifyLabels,
} from "./classify-facts";
import { DraftTrigger } from "./draft-trigger";
import { Jev, type JevError } from "./jev";
import { readFacts } from "./read-facts";

export type ClassifyResult = "classified" | "unchanged" | "skipped";

export interface ClassifierShape {
  readonly classify: (
    job: ClassifyJob
  ) => Effect.Effect<ClassifyResult, JevError | SecretBoxError | Transient>;
}

export class Classifier extends Context.Tag("@avazal/ai/Classifier")<
  Classifier,
  ClassifierShape
>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const ClassifierLive = Layer.effect(
  Classifier,
  Effect.gen(function* () {
    const store = yield* AiStore;
    const labelStore = yield* LabelStore;
    const drafts = yield* DraftTrigger;
    const services = Context.make(SecretBox, yield* SecretBox).pipe(
      Context.add(Jev, yield* Jev)
    );

    const optionsFor = (
      job: ClassifyJob,
      senderEmail: string,
      override: SenderOverride | null
    ) =>
      Effect.all({
        account: labelStore.forAccount(job.accountId),
        labelOverrides: labelStore.senderOverrides(job.accountId, senderEmail),
      }).pipe(
        Effect.map(
          ({ account, labelOverrides }): ClassifyOptions => ({
            override,
            labels: account?.labels ?? [],
            labelOverrides,
          })
        )
      );

    const relabel = (
      job: ClassifyJob,
      loaded: LoadedFacts,
      options: ClassifyOptions
    ) =>
      Effect.gen(function* () {
        const outcome = yield* classifyLabels(
          yield* readFacts(loaded),
          options
        );
        const written = yield* labelStore.writeLabels({
          accountId: job.accountId,
          organizationId: loaded.organizationId,
          messageId: job.messageId,
          labels: outcome.labels,
          assignments: outcome.assignments,
          now: yield* now,
        });
        return written ? ("classified" as const) : ("unchanged" as const);
      });

    const afterClassified = (job: ClassifyJob, loaded: LoadedFacts) =>
      drafts.afterClassified(job.accountId, loaded.threadId, job.messageId);

    const classifyAll = (
      job: ClassifyJob,
      loaded: LoadedFacts,
      options: ClassifyOptions
    ) =>
      Effect.gen(function* () {
        const outcome = yield* classifyFacts(yield* readFacts(loaded), options);
        const written = yield* store.writeClassification({
          accountId: job.accountId,
          organizationId: loaded.organizationId,
          threadId: loaded.threadId,
          classification: outcome.classification,
          assignments: outcome.assignments,
          model: outcome.model,
          now: yield* now,
        });
        yield* Effect.logInfo("message classified").pipe(
          Effect.annotateLogs({
            source: outcome.classification.source,
            tab: outcome.classification.tab,
            labels: outcome.assignments.length,
            written,
            inputTokens: outcome.usage?.input_tokens ?? 0,
          })
        );
        yield* afterClassified(job, loaded);
        return written ? ("classified" as const) : ("unchanged" as const);
      });

    const classify = (job: ClassifyJob) =>
      Effect.gen(function* () {
        const loaded = yield* store.facts(job.accountId, job.messageId);
        if (!loaded) {
          return "skipped" as const;
        }
        if (isFromOwner(loaded.message)) {
          yield* drafts.afterOwnerSent(job.accountId, loaded.threadId);
          return "skipped" as const;
        }
        const senderEmail = parseAddress(loaded.message.fromAddress).email;
        const override = yield* store.override(job.accountId, senderEmail);
        const existing = yield* store.classification(job.messageId);
        const options = optionsFor(job, senderEmail, override);
        if (job.labelsOnly === true && existing !== undefined) {
          return yield* relabel(job, loaded, yield* options);
        }
        if (override === null && standsWithoutOverride(existing)) {
          yield* afterClassified(job, loaded);
          return "unchanged" as const;
        }
        return yield* classifyAll(job, loaded, yield* options);
      }).pipe(
        Effect.provide(services),
        Effect.withSpan("Classifier.classify"),
        Effect.annotateLogs({
          accountId: job.accountId,
          messageId: job.messageId,
        })
      );

    return Classifier.of({ classify });
  })
);
