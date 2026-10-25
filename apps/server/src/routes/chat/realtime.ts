import { ChatWrites } from "@avazal/chat-sync/chat-writes";
import type { ReadRequest } from "@avazal/schema/chat-api";
import { CurrentSession } from "@avazal/schema/mail";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const realtimeHeartbeat = () =>
  Effect.logDebug("chat heartbeat arrives with realtime presence").pipe(
    Effect.withSpan("RealtimeApi.heartbeat")
  );

export const realtimeTyping = () =>
  Effect.logDebug("chat typing arrives with realtime presence").pipe(
    Effect.withSpan("RealtimeApi.typing")
  );

export const realtimeRead = ({ payload }: { readonly payload: ReadRequest }) =>
  Effect.gen(function* () {
    const chat = yield* ChatWrites;
    yield* chat.read(yield* CurrentSession, payload).pipe(
      Effect.catchTags({
        WriteNotFound: () => Effect.fail(new HttpApiError.NotFound()),
        Rejected: (error) =>
          Effect.logWarning("chat read not stored").pipe(
            Effect.annotateLogs({ reason: error.reason })
          ),
      })
    );
  }).pipe(
    Effect.withSpan("RealtimeApi.read"),
    Effect.annotateLogs({ conversationId: payload.conversationId })
  );
