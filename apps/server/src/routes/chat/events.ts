import { ChatEvents } from "@avazal/chat/chat-events";
import { type ChatHintSignal, ChatHints } from "@avazal/chat/chat-hints";
import { ChatRealtime } from "@avazal/chat/realtime";
import { AvazalApi } from "@avazal/schema/avazal-api";
import { Presence } from "@avazal/schema/chat";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Match, Schema, Stream } from "effect";
import { found } from "../../http/api-errors";
import { hintStream, sessionCheck, sseResponse } from "../../http/hint-stream";

const encodePresences = Schema.encodeSync(Schema.Array(Presence));

const key = Match.typeTags<ChatHintSignal>()({
  Changed: ({ workspaceId }) => `Changed:${workspaceId}`,
  Resync: () => "Resync",
  Presence: ({ workspaceId, presences }) =>
    `Presence:${workspaceId}:${presences.map((presence) => presence.memberId).join(",")}`,
  Typing: ({ conversationId, threadRootId, memberId }) =>
    `Typing:${conversationId}:${threadRootId ?? ""}:${memberId}`,
  CanvasActivity: ({ fileId, memberId }) =>
    `CanvasActivity:${fileId}:${memberId ?? ""}`,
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
  CanvasActivity: ({ workspaceId, fileId, memberId }) =>
    named("canvas", { workspaceId, fileId, memberId: memberId ?? null }),
});

export const chatEventStream = (
  signals: Stream.Stream<ChatHintSignal>,
  visible: (signal: ChatHintSignal) => Effect.Effect<boolean>,
  sessionValid: Effect.Effect<boolean>
) => hintStream(signals, { key, line, visible }, sessionValid);

export const ChatEventsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatEvents",
  (handlers) =>
    Effect.gen(function* () {
      const hints = yield* ChatHints;
      const realtime = yield* ChatRealtime;
      const events = yield* ChatEvents;

      return handlers
        .handle("stream", () =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const sessionValid = yield* sessionCheck(member);
            const body = Stream.unwrapScoped(
              Effect.map(hints.subscribe(member.organizationId), (signals) =>
                chatEventStream(
                  signals,
                  realtime.audience(member),
                  sessionValid
                )
              )
            );
            return sseResponse(body);
          }).pipe(Effect.withSpan("ChatEventsApi.stream"))
        )
        .handle("list", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(events.list(member, urlParams.workspaceId, urlParams.after))
          ).pipe(
            Effect.map((list) => ({ events: list })),
            Effect.withSpan("ChatEventsApi.list"),
            Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
          )
        );
    })
);
