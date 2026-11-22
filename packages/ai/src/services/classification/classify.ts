import { MAIL_FACTS } from "@avazal/ambient/domain/triggers/facts";
import {
  AmbientLabels,
  type Candidates,
  NO_CANDIDATES,
} from "@avazal/ambient/services/labels";
import { Billing } from "@avazal/billing/ports/billing";
import { SendAs } from "@avazal/mail/services/outbox/send-as";
import type {
  Classification as AmbientLabel,
  MessageRef,
} from "@avazal/schema/ambient/classification";
import { Classification } from "@avazal/schema/mail/ai";
import type { Transient } from "@avazal/schema/providers/errors";
import {
  Clock,
  Context,
  DateTime,
  Effect,
  Either,
  Layer,
  Option,
} from "effect";
import { decidedLabel, fallbackLabel } from "../../domain/ambient/label";
import { isDecided } from "../../domain/classification-source";
import { CostWindowsConfig, windowStart } from "../../domain/cost-windows";
import { inSpamOrTrash, isFromOwner } from "../../domain/facts/stored-facts";
import { type ClassifyJob, laneOf } from "../../domain/jobs";
import { AiStore, type LoadedFacts } from "../../repositories/ai-store";
import { DraftTrigger } from "../drafts/draft-trigger";
import { attemptOrFallback } from "../jev/attempts";
import { Jev, type JevError } from "../jev/jev";
import { ownerAliases } from "../owner-aliases";
import { classifyFacts, needsModel } from "./classify-facts";
import { readFacts } from "./read-facts";

export type ClassifyResult =
  | "classified"
  | "unchanged"
  | "skipped"
  | "deferred"
  | "fallback";

type ClassifyMode = "with_model" | "without_model";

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
    const drafts = yield* DraftTrigger;
    const sendAs = yield* SendAs;
    const billing = yield* Billing;
    const services = Context.make(Jev, yield* Jev);
    const windows = yield* CostWindowsConfig;
    const ambient = yield* Effect.serviceOption(AmbientLabels);

    const mailRef = (loaded: LoadedFacts, job: ClassifyJob): MessageRef => ({
      source: "mail",
      conversationId: loaded.threadId,
      id: job.messageId,
    });

    const liveAmbient = (job: ClassifyJob) =>
      laneOf(job) === "backfill" ? Option.none() : ambient;

    const recordAmbient = (
      job: ClassifyJob,
      loaded: LoadedFacts,
      candidates: Candidates,
      labelled: {
        readonly label: AmbientLabel;
        readonly about: readonly string[];
      }
    ) =>
      Option.match(liveAmbient(job), {
        onNone: () => Effect.void,
        onSome: (labels) =>
          Effect.asVoid(
            labels.record({
              ...labelled,
              organizationId: loaded.organizationId,
              threadId: loaded.threadId,
              facts: MAIL_FACTS,
              candidates,
            })
          ),
      });

    const candidatesFor = (job: ClassifyJob, loaded: LoadedFacts) =>
      Option.match(liveAmbient(job), {
        onNone: () => Effect.succeed(NO_CANDIDATES),
        onSome: (labels) =>
          labels.candidates(
            loaded.organizationId,
            MAIL_FACTS,
            loaded.ownerUserId
          ),
      });

    const modelGate = (
      job: ClassifyJob,
      loaded: LoadedFacts,
      mode: ClassifyMode
    ) =>
      Effect.gen(function* () {
        const facts = readFacts(
          loaded,
          yield* ownerAliases(sendAs, job.accountId)
        );
        if (!needsModel(facts)) {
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

    const afterClassified = (job: ClassifyJob, loaded: LoadedFacts) =>
      drafts.afterClassified(
        job.accountId,
        loaded.threadId,
        job.messageId,
        laneOf(job)
      );

    const classifyMessage = (
      job: ClassifyJob,
      loaded: LoadedFacts,
      mode: ClassifyMode
    ) =>
      Effect.gen(function* () {
        const gated = yield* modelGate(job, loaded, mode);
        if (Either.isLeft(gated)) {
          return gated.left;
        }
        const candidates = yield* candidatesFor(job, loaded);
        const outcome = yield* classifyFacts(gated.right, candidates.topics);
        const written = yield* store.writeClassification({
          accountId: job.accountId,
          organizationId: loaded.organizationId,
          classification: outcome.classification,
          model: outcome.model,
          now: yield* DateTime.nowAsDate,
        });
        yield* Effect.logInfo("message classified").pipe(
          Effect.annotateLogs({
            source: outcome.classification.source,
            rule: outcome.rule,
            tab: outcome.classification.tab,
            written,
            inputTokens: outcome.usage?.input_tokens ?? 0,
          })
        );
        yield* recordAmbient(
          job,
          loaded,
          candidates,
          decidedLabel(
            mailRef(loaded, job),
            outcome.decision,
            candidates.topics
          )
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
        if (isDecided(yield* store.classificationSource(job.messageId))) {
          yield* afterClassified(job, loaded);
          return "unchanged" as const;
        }
        return yield* classifyMessage(job, loaded, mode);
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
        if (!loaded || (yield* store.classificationSource(job.messageId))) {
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
          }),
          model: null,
          now: yield* DateTime.nowAsDate,
        });
        yield* recordAmbient(job, loaded, NO_CANDIDATES, {
          label: fallbackLabel(mailRef(loaded, job)),
          about: [],
        });
        yield* Effect.logWarning("model kept failing, stored fallback").pipe(
          Effect.annotateLogs({ reason })
        );
        return "fallback" as const;
      });

    const classifyAttempt = (job: ClassifyJob, attempt: number) =>
      classify(job).pipe(
        attemptOrFallback(attempt, (reason) => fallback(job, reason)),
        Effect.withSpan("Classifier.classifyAttempt"),
        Effect.annotateLogs({ messageId: job.messageId, attempt })
      );

    return Classifier.of({ classify, classifyAttempt });
  })
);
