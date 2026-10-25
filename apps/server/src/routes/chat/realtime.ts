import { ChatRealtime } from "@avazal/chat/realtime";
import { ChatWrites } from "@avazal/chat-sync/chat-writes";
import { PresencePoll } from "@avazal/chat-sync/poll-presence";
import type {
  HeartbeatRequest,
  ReadRequest,
  TypingRequest,
} from "@avazal/schema/chat-api";
import { CurrentSession } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import { found } from "./found";

export const realtimeHeartbeat = ({
  payload,
}: {
  readonly payload: HeartbeatRequest;
}) =>
  Effect.gen(function* () {
    const realtime = yield* ChatRealtime;
    const beat = yield* realtime.heartbeat(yield* CurrentSession, payload);
    yield* (yield* PresencePoll).request(beat.due);
    return { workspaces: beat.workspaces };
  }).pipe(Effect.withSpan("RealtimeApi.heartbeat"));

export const realtimeTyping = ({
  payload,
}: {
  readonly payload: TypingRequest;
}) =>
  Effect.gen(function* () {
    const realtime = yield* ChatRealtime;
    yield* found(realtime.typing(yield* CurrentSession, payload));
  }).pipe(
    Effect.withSpan("RealtimeApi.typing"),
    Effect.annotateLogs({ conversationId: payload.conversationId })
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
