import { chatFacts } from "@avazal/ambient/domain/triggers/facts";
import type { Shortlisted } from "@avazal/ambient/domain/triggers/item-match";
import type { LabelSeen } from "@avazal/ambient/repositories/label-store";
import { type Arrival, BrainLinks } from "@avazal/ambient/services/brain-links";
import {
  AmbientLabels,
  type Candidates,
} from "@avazal/ambient/services/labels";
import { Billing } from "@avazal/billing/ports/billing";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import { jevState, reachesJev } from "../../domain/ambient/chat-input";
import {
  type AmbientDecision,
  type Decided,
  decidedLabel,
  fallbackLabel,
} from "../../domain/ambient/label";
import { ambientQuestions } from "../../domain/ambient/questions";
import type { ClassifyChatJob } from "../../domain/jobs";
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

interface Asked {
  readonly candidates: Candidates;
  readonly items: readonly Shortlisted[];
}

const LIVE_WINDOW = Duration.minutes(15);

const connect = (arrival: Arrival) =>
  Effect.flatMap(
    Effect.serviceOption(BrainLinks),
    Option.match({
      onNone: () => Effect.void,
      onSome: (brain) => Effect.asVoid(brain.connect(arrival)),
    })
  );

const isLive = (arrival: ChatArrival, now: number) =>
  now - arrival.sentAt.getTime() <= Duration.toMillis(LIVE_WINDOW);

const needsLabel = (seen: LabelSeen, arrival: ChatArrival) =>
  seen === "new" || (seen === "changed" && arrival.edited);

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
      { candidates, items }: Asked,
      attempt: number
    ) =>
      jev
        .decide(
          jevState(arrival, job.messageId, items),
          ambientQuestions(candidates.topics, candidates.prompts, items)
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
      asked: Asked,
      attempt: number
    ) =>
      reachesJev(arrival, job.messageId, asked.items)
        ? Effect.map(
            decide(job, arrival, asked, attempt),
            Option.match({
              onNone: (): Decided => ({ label: fallbackLabel(ref) }),
              onSome: (decision) =>
                decidedLabel(ref, decision, asked.candidates, asked.items),
            })
          )
        : Effect.succeed(decidedLabel(ref, undefined, asked.candidates));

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
        const seen = yield* labels.seen(job.organizationId, ref, arrival.text);
        if (!needsLabel(seen, arrival)) {
          return "unchanged" as const;
        }
        const facts = chatFacts(
          { ...arrival.place, reply: arrival.threadId !== job.messageId },
          arrival.author
        );
        const candidates = yield* labels.candidates(job.organizationId, facts);
        const items = yield* labels.items(
          job.organizationId,
          candidates.triggers,
          { message: ref, text: arrival.text, urls: arrival.urls }
        );
        const result = yield* labelled(
          job,
          ref,
          arrival,
          { candidates, items },
          attempt
        );
        yield* labels.record({
          ...result,
          text: arrival.text,
          organizationId: job.organizationId,
          threadId: arrival.threadId,
          facts,
          candidates,
        });
        yield* connect({
          label: result.label,
          direct: arrival.place.direct,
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
