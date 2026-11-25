import { chatFacts } from "@avazal/ambient/domain/triggers/facts";
import { type Arrival, BrainLinks } from "@avazal/ambient/services/brain-links";
import {
  AmbientLabels,
  type Candidates,
} from "@avazal/ambient/services/labels";
import { Billing } from "@avazal/billing/ports/billing";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import {
  type AmbientDecision,
  asksModel,
  decidedLabel,
  fallbackLabel,
} from "../../domain/ambient/label";
import { ambientQuestions } from "../../domain/ambient/questions";
import { truncate } from "../../domain/facts/excerpt";
import type { ClassifyChatJob } from "../../domain/jobs";
import { neutralizeChat } from "../../domain/prompts/neutralize";
import {
  type ChatArrival,
  ChatArrivals,
} from "../../repositories/ambient/chat-arrivals";
import { attemptOrFallback } from "../jev/attempts";
import { Jev, type JevError } from "../jev/jev";

export type ChatClassifyResult = "labelled" | "unchanged" | "skipped";

export interface AmbientClassifierShape {
  readonly classifyAttempt: (
    job: ClassifyChatJob,
    attempt: number
  ) => Effect.Effect<ChatClassifyResult, JevError>;
}

export class AmbientClassifier extends Context.Tag(
  "@avazal/ai/AmbientClassifier"
)<AmbientClassifier, AmbientClassifierShape>() {}

const LIVE_WINDOW = Duration.minutes(15);
const TEXT_CHARS = 4000;

const jevState = (arrival: ChatArrival, messageId: string) => ({
  message: {
    text: truncate(neutralizeChat(arrival.text), TEXT_CHARS),
    author: arrival.authorKind,
    place: arrival.place.kind,
    shared_channel: arrival.place.shared,
    in_thread: arrival.threadId !== messageId,
  },
});

const connect = (arrival: Arrival) =>
  Effect.flatMap(
    Effect.serviceOption(BrainLinks),
    Option.match({
      onNone: () => Effect.void,
      onSome: (brain) => Effect.asVoid(brain.connect(arrival)),
    })
  );

const isLive = (arrival: ChatArrival, now: number) =>
  !arrival.edited &&
  now - arrival.sentAt.getTime() <= Duration.toMillis(LIVE_WINDOW);

export const AmbientClassifierLive = Layer.effect(
  AmbientClassifier,
  Effect.gen(function* () {
    const arrivals = yield* ChatArrivals;
    const labels = yield* AmbientLabels;
    const jev = yield* Jev;
    const billing = yield* Billing;

    const decide = (
      job: ClassifyChatJob,
      arrival: ChatArrival,
      candidates: Candidates,
      attempt: number
    ) =>
      jev
        .decide(
          jevState(arrival, job.messageId),
          ambientQuestions(candidates.topics)
        )
        .pipe(
          Effect.tap(() =>
            billing.track({ id: job.organizationId }, "classifications")
          ),
          Effect.map(
            (decision): Option.Option<AmbientDecision> => Option.some(decision)
          ),
          attemptOrFallback(attempt, (reason) =>
            Effect.logWarning("model kept failing, labelled fallback").pipe(
              Effect.annotateLogs({ reason }),
              Effect.as(Option.none<AmbientDecision>())
            )
          )
        );

    const labelled = (
      job: ClassifyChatJob,
      ref: MessageRef,
      arrival: ChatArrival,
      candidates: Candidates,
      attempt: number
    ) =>
      arrival.authorKind === "app" || !asksModel(arrival.text)
        ? Effect.succeed(decidedLabel(ref, undefined, candidates.topics))
        : Effect.map(
            decide(job, arrival, candidates, attempt),
            Option.match({
              onNone: () => ({ label: fallbackLabel(ref), about: [] }),
              onSome: (decision) =>
                decidedLabel(ref, decision, candidates.topics),
            })
          );

    const classifyAttempt = (job: ClassifyChatJob, attempt: number) =>
      Effect.gen(function* () {
        const found = yield* arrivals.load(job);
        const now = yield* Clock.currentTimeMillis;
        if (Option.isNone(found) || !isLive(found.value, now)) {
          return "skipped" as const;
        }
        const arrival = found.value;
        const ref: MessageRef = {
          source: "chat",
          conversationId: job.conversationId,
          id: job.messageId,
        };
        if (yield* labels.exists(ref)) {
          return "unchanged" as const;
        }
        const facts = chatFacts(arrival.place, arrival.author);
        const candidates = yield* labels.candidates(job.organizationId, facts);
        const result = yield* labelled(job, ref, arrival, candidates, attempt);
        yield* labels.record({
          ...result,
          organizationId: job.organizationId,
          threadId: arrival.threadId,
          facts,
          candidates,
        });
        yield* connect({
          label: result.label,
          organizationId: job.organizationId,
          text: arrival.text,
          threadId: arrival.threadId,
          urls: arrival.urls,
        });
        return "labelled" as const;
      }).pipe(
        Effect.withSpan("AmbientClassifier.classifyAttempt"),
        Effect.annotateLogs({
          conversationId: job.conversationId,
          messageId: job.messageId,
          attempt,
        })
      );

    return AmbientClassifier.of({ classifyAttempt });
  })
);
