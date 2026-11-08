import { Billing } from "@avazal/billing/ports/billing";
import { SendAs } from "@avazal/mail/services/outbox/send-as";
import { Classification, type SenderOverride } from "@avazal/schema/mail/ai";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import type { Transient } from "@avazal/schema/providers/errors";
import { Clock, Context, DateTime, Effect, Either, Layer } from "effect";
import { CostWindowsConfig, windowStart } from "../../domain/cost-windows";
import { standsWithoutOverride } from "../../domain/drafts/supersedes";
import { inSpamOrTrash, isFromOwner } from "../../domain/facts/stored-facts";
import { type ClassifyJob, laneOf } from "../../domain/jobs";
import { AiStore, type LoadedFacts } from "../../repositories/ai-store";
import { LabelStore } from "../../repositories/labels/label-store";
import { DraftTrigger } from "../drafts/draft-trigger";
import { Jev, type JevError } from "../jev/jev";
import { ownerAliases } from "../owner-aliases";
import {
  type ClassifyOptions,
  classifyFacts,
  classifyLabels,
  type ModelUse,
  needsModel,
} from "./classify-facts";
import { readFacts } from "./read-facts";

export type ClassifyResult =
  | "classified"
  | "unchanged"
  | "skipped"
  | "deferred"
  | "fallback";

type ClassifyMode = "with_model" | "without_model";

const CLASSIFY_ATTEMPTS = 3;

export interface ClassifierShape {
  readonly classify: (
    job: ClassifyJob,
    mode?: ClassifyMode
  ) => Effect.Effect<ClassifyResult, JevError | Transient>;
  readonly classifyAttempt: (
    job: ClassifyJob,
    attempt: number
  ) => Effect.Effect<ClassifyResult, JevError | Transient>;
}

export class Classifier extends Context.Tag("@avazal/ai/Classifier")<
  Classifier,
  ClassifierShape
>() {}

export const ClassifierLive = Layer.effect(
  Classifier,
  Effect.gen(function* () {
    const store = yield* AiStore;
    const labelStore = yield* LabelStore;
    const drafts = yield* DraftTrigger;
    const sendAs = yield* SendAs;
    const billing = yield* Billing;
    const services = Context.make(Jev, yield* Jev);
    const windows = yield* CostWindowsConfig;

    const modelGate = (
      job: ClassifyJob,
      loaded: LoadedFacts,
      options: ClassifyOptions,
      use: ModelUse,
      mode: ClassifyMode
    ) =>
      Effect.gen(function* () {
        const facts = readFacts(
          loaded,
          yield* ownerAliases(sendAs, job.accountId)
        );
        if (!needsModel(facts, options, use)) {
          return Either.right(facts);
        }
        const since = windowStart(
          yield* Clock.currentTimeMillis,
          windows.model
        );
        if (loaded.message.internalDate < since) {
          return Either.left("skipped" as const);
        }
        return mode === "without_model"
          ? Either.left("deferred" as const)
          : Either.right(facts);
      });

    const billed = (loaded: LoadedFacts, written: boolean) =>
      Effect.as(
        written
          ? billing.track({ id: loaded.organizationId }, "classifications")
          : Effect.void,
        written ? ("classified" as const) : ("unchanged" as const)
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
      options: ClassifyOptions,
      mode: ClassifyMode
    ) =>
      Effect.gen(function* () {
        const gated = yield* modelGate(job, loaded, options, "labels", mode);
        if (Either.isLeft(gated)) {
          return gated.left;
        }
        const outcome = yield* classifyLabels(gated.right, options);
        const written = yield* labelStore.writeLabels({
          accountId: job.accountId,
          organizationId: loaded.organizationId,
          messageId: job.messageId,
          labels: outcome.labels,
          assignments: outcome.assignments,
          now: yield* DateTime.nowAsDate,
        });
        return yield* billed(loaded, written);
      });

    const afterClassified = (job: ClassifyJob, loaded: LoadedFacts) =>
      drafts.afterClassified(
        job.accountId,
        loaded.threadId,
        job.messageId,
        laneOf(job)
      );

    const classifyAll = (
      job: ClassifyJob,
      loaded: LoadedFacts,
      options: ClassifyOptions,
      mode: ClassifyMode
    ) =>
      Effect.gen(function* () {
        const gated = yield* modelGate(job, loaded, options, "classify", mode);
        if (Either.isLeft(gated)) {
          return gated.left;
        }
        const outcome = yield* classifyFacts(gated.right, options);
        const written = yield* store.writeClassification({
          accountId: job.accountId,
          organizationId: loaded.organizationId,
          classification: outcome.classification,
          assignments: outcome.assignments,
          model: outcome.model,
          now: yield* DateTime.nowAsDate,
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
        return yield* billed(loaded, written);
      });

    const classify = (job: ClassifyJob, mode: ClassifyMode = "with_model") =>
      Effect.gen(function* () {
        const loaded = yield* store.facts(job.accountId, job.messageId);
        if (!loaded) {
          return "skipped" as const;
        }
        if (isFromOwner(loaded.message)) {
          yield* drafts.afterOwnerSent(job.accountId, loaded.threadId);
          return "skipped" as const;
        }
        if (inSpamOrTrash(loaded.message)) {
          return "skipped" as const;
        }
        const senderEmail = parseAddress(loaded.message.fromAddress).email;
        const override = yield* store.override(job.accountId, senderEmail);
        const existing = yield* store.classification(job.messageId);
        const options = optionsFor(job, senderEmail, override);
        if (job.labelsOnly === true && existing !== undefined) {
          return yield* relabel(job, loaded, yield* options, mode);
        }
        if (override === null && standsWithoutOverride(existing)) {
          yield* afterClassified(job, loaded);
          return "unchanged" as const;
        }
        return yield* classifyAll(job, loaded, yield* options, mode);
      }).pipe(
        Effect.provide(services),
        Effect.withSpan("Classifier.classify"),
        Effect.annotateLogs({
          accountId: job.accountId,
          messageId: job.messageId,
          lane: laneOf(job),
          mode,
        })
      );

    const fallback = (job: ClassifyJob, reason: string) =>
      Effect.gen(function* () {
        const loaded = yield* store.facts(job.accountId, job.messageId);
        if (!loaded || (yield* store.classification(job.messageId))) {
          return "unchanged" as const;
        }
        yield* store.writeClassification({
          accountId: job.accountId,
          organizationId: loaded.organizationId,
          classification: new Classification({
            messageId: job.messageId,
            tab: "other",
            source: "fallback",
            fromPerson: null,
            needsReply: null,
            labels: [],
          }),
          assignments: [],
          model: null,
          now: yield* DateTime.nowAsDate,
        });
        yield* Effect.logWarning("model kept failing, stored fallback").pipe(
          Effect.annotateLogs({ reason })
        );
        return "fallback" as const;
      });

    const classifyAttempt = (job: ClassifyJob, attempt: number) =>
      classify(job).pipe(
        Effect.catchTag("JevError", (error) =>
          attempt < CLASSIFY_ATTEMPTS
            ? Effect.fail(error)
            : fallback(job, error.reason)
        ),
        Effect.withSpan("Classifier.classifyAttempt"),
        Effect.annotateLogs({ messageId: job.messageId, attempt })
      );

    return Classifier.of({ classify, classifyAttempt });
  })
);
