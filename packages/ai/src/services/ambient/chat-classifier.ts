import { Billing } from "@avazal/billing/ports/billing";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { chatMessageRef } from "@avazal/schema/ambient/classification";
import { Context, Effect, Layer, Option } from "effect";
import { chatState, chatText } from "../../domain/ambient/chat-state";
import {
  fallbackLabel,
  labelFrom,
  ruleLabel,
  worthAsking,
} from "../../domain/ambient/label";
import type { ChatClassifyJob } from "../../domain/jobs";
import { AmbientLabels } from "../../repositories/ambient/ambient-labels";
import { attemptOrFallback } from "../jev/attempts";
import { Jev, type JevError } from "../jev/jev";
import { type LabelTarget, labelQuestions, recordLabel } from "./label-hooks";

export type ChatClassifyResult =
  | "classified"
  | "ruled"
  | "unchanged"
  | "skipped"
  | "fallback";

const EARLIER_MESSAGES = 3;

export interface ChatClassifierShape {
  readonly classifyAttempt: (
    job: ChatClassifyJob,
    attempt: number
  ) => Effect.Effect<ChatClassifyResult, JevError>;
}

export class ChatClassifier extends Context.Tag("@avazal/ai/ChatClassifier")<
  ChatClassifier,
  ChatClassifierShape
>() {}

export const ChatClassifierLive = Layer.effect(
  ChatClassifier,
  Effect.gen(function* () {
    const lookups = yield* ChatLookups;
    const labels = yield* AmbientLabels;
    const billing = yield* Billing;
    const jev = yield* Jev;
    const services = Context.make(AmbientLabels, labels);

    const targetOf = (job: ChatClassifyJob): LabelTarget => ({
      organizationId: job.organizationId,
      message: chatMessageRef(job.conversationId, job.messageId),
    });

    const classify = (job: ChatClassifyJob) =>
      Effect.gen(function* () {
        const target = targetOf(job);
        if (yield* labels.exists(target.message)) {
          return "unchanged" as const;
        }
        const context = yield* lookups.context(
          job.conversationId,
          job.messageId,
          EARLIER_MESSAGES
        );
        if (Option.isNone(context) || context.value.message.kind === "system") {
          return "skipped" as const;
        }
        const { message } = context.value;
        if (!worthAsking(chatText(message), message.author._tag === "App")) {
          yield* recordLabel(target, ruleLabel(target.message));
          return "ruled" as const;
        }
        const decision = yield* jev.decide(
          chatState(context.value),
          yield* labelQuestions(target)
        );
        const written = yield* recordLabel(
          target,
          labelFrom(target.message, decision.answers, decision.model),
          decision.answers
        );
        if (written) {
          yield* billing.track({ id: job.organizationId }, "classifications");
        }
        return written ? ("classified" as const) : ("unchanged" as const);
      });

    const fallback = (job: ChatClassifyJob, reason: string) =>
      Effect.gen(function* () {
        const target = targetOf(job);
        yield* recordLabel(target, fallbackLabel(target.message));
        yield* Effect.logWarning("model kept failing, stored fallback").pipe(
          Effect.annotateLogs({ reason })
        );
        return "fallback" as const;
      });

    const classifyAttempt = (job: ChatClassifyJob, attempt: number) =>
      classify(job).pipe(
        attemptOrFallback(attempt, (reason) => fallback(job, reason)),
        Effect.provide(services),
        Effect.withSpan("ChatClassifier.classifyAttempt"),
        Effect.annotateLogs({
          organizationId: job.organizationId,
          conversationId: job.conversationId,
          attempt,
        })
      );

    return ChatClassifier.of({ classifyAttempt });
  })
);
