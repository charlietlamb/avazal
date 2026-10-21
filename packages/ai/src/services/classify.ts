import { SecretBox, type SecretBoxError } from "@avazal/auth/secret-box";
import { Billing } from "@avazal/billing/billing";
import type { Transient } from "@avazal/google-sync/errors";
import { SendAs } from "@avazal/mail/send-as";
import { Classification, type SenderOverride } from "@avazal/schema/mail-ai";
import { parseAddress } from "@avazal/schema/recipient";
import { Clock, Context, Effect, Layer } from "effect";
import { CostWindowsConfig, windowStart } from "../domain/cost-windows";
import type { MessageFacts } from "../domain/facts";
import { type ClassifyJob, laneOf } from "../domain/jobs";
import { inSpamOrTrash, isFromOwner } from "../domain/stored-facts";
import { standsWithoutOverride } from "../domain/supersedes";
import { AiStore, type LoadedFacts } from "../repositories/ai-store";
import { LabelStore } from "../repositories/label-store";
import {
  type ClassifyOptions,
  classifyFacts,
  classifyLabels,
  type ModelUse,
  needsModel,
} from "./classify-facts";
import { DraftTrigger } from "./draft-trigger";
import { Jev, type JevError } from "./jev";
import { ownerAliases } from "./owner-aliases";
import { readFacts } from "./read-facts";

export type ClassifyResult =
  | "classified"
  | "unchanged"
  | "skipped"
  | "deferred"
  | "fallback";

export type ClassifyMode = "with_model" | "without_model";

const CLASSIFY_ATTEMPTS = 3;

export interface ClassifierShape {
  readonly classify: (
    job: ClassifyJob,
    mode?: ClassifyMode
  ) => Effect.Effect<ClassifyResult, JevError | SecretBoxError | Transient>;
  readonly classifyAttempt: (
    job: ClassifyJob,
    attempt: number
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
    const sendAs = yield* SendAs;
    const billing = yield* Billing;
    const services = Context.make(SecretBox, yield* SecretBox).pipe(
      Context.add(Jev, yield* Jev)
    );
    const windows = yield* CostWindowsConfig;

    const modelGate = (
      loaded: LoadedFacts,
      facts: MessageFacts,
      options: ClassifyOptions,
      use: ModelUse,
      mode: ClassifyMode
    ) =>
      Effect.gen(function* () {
        if (!needsModel(facts, options, use)) {
          return;
        }
        const since = windowStart(
          yield* Clock.currentTimeMillis,
          windows.model
        );
        if (loaded.message.internalDate < since) {
          return "skipped" as const;
        }
        return mode === "without_model" ? ("deferred" as const) : undefined;
      });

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

    const factsOf = (job: ClassifyJob, loaded: LoadedFacts) =>
      Effect.flatMap(ownerAliases(sendAs, job.accountId), (aliases) =>
        readFacts(loaded, aliases)
      );

    const relabel = (
      job: ClassifyJob,
      loaded: LoadedFacts,
      options: ClassifyOptions,
      mode: ClassifyMode
    ) =>
      Effect.gen(function* () {
        const facts = yield* factsOf(job, loaded);
        const gated = yield* modelGate(loaded, facts, options, "labels", mode);
        if (gated !== undefined) {
          return gated;
        }
        const outcome = yield* classifyLabels(facts, options);
        const written = yield* labelStore.writeLabels({
          accountId: job.accountId,
          organizationId: loaded.organizationId,
          messageId: job.messageId,
          labels: outcome.labels,
          assignments: outcome.assignments,
          now: yield* now,
        });
        if (written) {
          yield* billing.track(
            { id: loaded.organizationId },
            "classifications"
          );
        }
        return written ? ("classified" as const) : ("unchanged" as const);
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
        const facts = yield* factsOf(job, loaded);
        const gated = yield* modelGate(
          loaded,
          facts,
          options,
          "classify",
          mode
        );
        if (gated !== undefined) {
          return gated;
        }
        const outcome = yield* classifyFacts(facts, options);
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
        if (written) {
          yield* billing.track(
            { id: loaded.organizationId },
            "classifications"
          );
        }
        return written ? ("classified" as const) : ("unchanged" as const);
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

    const fallback = (job: ClassifyJob) =>
      Effect.gen(function* () {
        const loaded = yield* store.facts(job.accountId, job.messageId);
        if (!loaded || (yield* store.classification(job.messageId))) {
          return "unchanged" as const;
        }
        yield* store.writeClassification({
          accountId: job.accountId,
          organizationId: loaded.organizationId,
          threadId: loaded.threadId,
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
          now: yield* now,
        });
        yield* Effect.logWarning("model kept failing, stored fallback");
        return "fallback" as const;
      });

    const classifyAttempt = (job: ClassifyJob, attempt: number) =>
      classify(job).pipe(
        Effect.catchTag("JevError", (error) =>
          attempt < CLASSIFY_ATTEMPTS ? Effect.fail(error) : fallback(job)
        ),
        Effect.withSpan("Classifier.classifyAttempt"),
        Effect.annotateLogs({ messageId: job.messageId, attempt })
      );

    return Classifier.of({ classify, classifyAttempt });
  })
);
