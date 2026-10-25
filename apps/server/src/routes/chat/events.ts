import { ChatEvents } from "@avazal/chat/chat-events";
import { type ChatHintSignal, ChatHints } from "@avazal/chat/chat-hints";
import { ChatRealtime } from "@avazal/chat/realtime";
import { Presence } from "@avazal/schema/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { CurrentSession } from "@avazal/schema/principal";
import { Effect, Match, Schema, Stream } from "effect";
import { hintStream, sessionCheck, sseResponse } from "../../http/hint-stream";
import { found } from "./found";

const encodePresences = Schema.encodeSync(Schema.Array(Presence));

const key = Match.typeTags<ChatHintSignal>()({
  Changed: ({ workspaceId }) => `Changed:${workspaceId}`,
  Resync: () => "Resync",
  Presence: ({ workspaceId, presences }) =>
    `Presence:${workspaceId}:${presences.map((presence) => presence.memberId).join(",")}`,
  Typing: ({ conversationId, threadRootId, memberId }) =>
    `Typing:${conversationId}:${threadRootId ?? ""}:${memberId}`,
});

const named = (event: string, data: unknown) =>
  `event: ${event}\ndata: ${JSON.stringify(data)}`;

const line = Match.typeTags<ChatHintSignal>()({
  Changed: ({ workspaceId, seq }) =>
    `data: ${JSON.stringify({ workspaceId, seq })}`,
  Resync: () => "event: resync\ndata: {}",
  Presence: ({ workspaceId, presences }) =>
    named("presence", { workspaceId, presences: encodePresences(presences) }),
  Typing: ({ workspaceId, conversationId, threadRootId, memberId }) =>
    named("typing", {
      workspaceId,
      conversationId,
      threadRootId: threadRootId ?? null,
      memberId,
    }),
});

export const chatEventStream = (
  signals: Stream.Stream<ChatHintSignal>,
  visible: (signal: ChatHintSignal) => Effect.Effect<boolean>,
  sessionValid: Effect.Effect<boolean>
) => hintStream(signals, { key, line, visible }, sessionValid);

export const streamChatEvents = () =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    const hints = yield* ChatHints;
    const realtime = yield* ChatRealtime;
    const sessionValid = yield* sessionCheck(session.userId);
    const body = Stream.unwrapScoped(
      Effect.map(hints.subscribe(session.organizationId), (signals) =>
        chatEventStream(signals, realtime.audience(session), sessionValid)
      )
    );
    return sseResponse(body);
  }).pipe(Effect.withSpan("ChatEventsApi.stream"));

interface ListRequest {
  readonly urlParams: {
    readonly after: number;
    readonly workspaceId: ChatWorkspaceId;
  };
}

export const listChatEvents = ({ urlParams }: ListRequest) =>
  Effect.gen(function* () {
    const events = yield* found(
      (yield* ChatEvents).list(
        yield* CurrentSession,
        urlParams.workspaceId,
        urlParams.after
      )
    );
    return { events };
  }).pipe(
    Effect.withSpan("ChatEventsApi.list"),
    Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
  );
