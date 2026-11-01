import type { Rejected } from "@avazal/chat/errors";
import { ChatRejected } from "@avazal/schema/chat-api";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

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

export const answeredIn =
  (api: string) =>
  <A, R>(
    name: string,
    effect: Effect.Effect<A, { readonly _tag: "WriteNotFound" } | Rejected, R>,
    logs: Readonly<Record<string, unknown>> = {}
  ) =>
    effect.pipe(
      Effect.catchTags({
        WriteNotFound: () => Effect.fail(new HttpApiError.NotFound()),
        Rejected: (error) => Effect.fail(chatRejected(error)),
      }),
      Effect.withSpan(`${api}.${name}`),
      Effect.annotateLogs(logs)
    );
