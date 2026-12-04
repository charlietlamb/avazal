import { Rejected } from "@avazal/chat/domain/errors";
import { ChatRejected } from "@avazal/schema/chat/api/chat";
import { Effect, Predicate, Record, Schema } from "effect";
import { notFound } from "../../http/api-errors";

export const chatRejected = (error: Rejected) =>
  new ChatRejected({
    ...Record.filter({ ...error }, Predicate.isNotUndefined),
    reason: error.reason,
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
