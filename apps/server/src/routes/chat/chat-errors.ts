import type { Rejected } from "@avazal/chat/errors";
import { ChatRejected } from "@avazal/schema/chat-api";
import { HttpApiError } from "@effect/platform";
import { Effect, Option } from "effect";

export const chatRejected = (error: Rejected) =>
  new ChatRejected({
    reason: error.reason,
    ...(error.recovery === undefined ? {} : { recovery: error.recovery }),
    ...(error.reconciliationId === undefined
      ? {}
      : { reconciliationId: error.reconciliationId }),
    ...(error.outcome === undefined ? {} : { outcome: error.outcome }),
    ...(error.reconnect === undefined ? {} : { reconnect: error.reconnect }),
  });

export const found = <A, E, R>(lookup: Effect.Effect<Option.Option<A>, E, R>) =>
  Effect.flatMap(
    lookup,
    Option.match({
      onNone: () => Effect.fail(new HttpApiError.NotFound()),
      onSome: Effect.succeed,
    })
  );

export const answered =
  (span: string) =>
  <A, R>(
    effect: Effect.Effect<A, { readonly _tag: "WriteNotFound" } | Rejected, R>
  ) =>
    effect.pipe(
      Effect.catchTags({
        WriteNotFound: () => Effect.fail(new HttpApiError.NotFound()),
        Rejected: (error) => Effect.fail(chatRejected(error)),
      }),
      Effect.withSpan(span)
    );

export const stored =
  (span: string) =>
  <A, R>(effect: Effect.Effect<A, { readonly _tag: "WriteNotFound" }, R>) =>
    effect.pipe(
      Effect.catchTag("WriteNotFound", () =>
        Effect.fail(new HttpApiError.NotFound())
      ),
      Effect.withSpan(span)
    );
