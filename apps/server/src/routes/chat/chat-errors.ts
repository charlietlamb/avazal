import { Rejected } from "@avazal/chat/domain/errors";
import { ChatRejected } from "@avazal/schema/chat/api/chat";
import { Effect, Predicate, Schema } from "effect";
import { notFound } from "../../http/api-errors";

export const chatRejected = (error: Rejected) =>
  new ChatRejected({
    reason: error.reason,
    ...(error.recovery === undefined ? {} : { recovery: error.recovery }),
    ...(error.reconciliationId === undefined
      ? {}
      : { reconciliationId: error.reconciliationId }),
    ...(error.outcome === undefined ? {} : { outcome: error.outcome }),
    ...(error.reconnect === undefined ? {} : { reconnect: error.reconnect }),
    ...(error.code === undefined ? {} : { code: error.code }),
    ...(error.retryAfterSeconds === undefined
      ? {}
      : { retryAfterSeconds: error.retryAfterSeconds }),
  });

export const answered =
  (span: string) =>
  <A, E, R>(
    effect: Effect.Effect<
      A,
      E | { readonly _tag: "WriteNotFound" } | Rejected,
      R
    >
  ) =>
    effect.pipe(
      Effect.catchIf(Predicate.isTagged("WriteNotFound"), notFound),
      Effect.catchIf(Schema.is(Rejected), (error) =>
        Effect.logWarning("chat request rejected").pipe(
          Effect.annotateLogs({ span, reason: error.reason }),
          Effect.zipRight(Effect.fail(chatRejected(error)))
        )
      ),
      Effect.withSpan(span)
    );

export const stored =
  (span: string) =>
  <A, R>(effect: Effect.Effect<A, { readonly _tag: "WriteNotFound" }, R>) =>
    effect.pipe(
      Effect.catchTag("WriteNotFound", notFound),
      Effect.withSpan(span)
    );
