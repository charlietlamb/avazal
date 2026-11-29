import { ChatEvents } from "@avazal/chat/repositories/chat-events";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import {
  type ChatHintSignal,
  ChatHints,
} from "@avazal/chat/services/chat-hints";
import { ChatRealtime } from "@avazal/chat/services/realtime";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CHAT_EVENT_PAGE } from "@avazal/schema/chat/api/events";
import {
  ChatAgentStatusFrame,
  ChatAmbientFrame,
  ChatCanvasFrame,
  ChatChangedFrame,
  ChatLinearFrame,
  ChatPresenceFrame,
  ChatTypingFrame,
} from "@avazal/schema/chat/live-events";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Chunk, Effect, Match, Option, Ref, Schema, Stream } from "effect";
import { found } from "../../http/api-errors";
import {
  latestPerKey,
  liveStream,
  sessionCheck,
  sseResponse,
} from "../../http/hint-stream";

const ARRIVED_LIMIT = 20;

type ChangedSignal = Extract<ChatHintSignal, { _tag: "Changed" }>;
type LiveSignal = Exclude<ChatHintSignal, ChangedSignal>;

export type ChangedFrames = (
  signal: ChangedSignal
) => Effect.Effect<readonly ChatChangedFrame[]>;

const key = (signal: ChatHintSignal) =>
  signal._tag === "Changed" ? `Changed:${signal.workspaceId}` : liveKey(signal);

const liveKey = Match.typeTags<LiveSignal>()({
  Resync: () => "Resync",
  Presence: ({ workspaceId, presences }) =>
    `Presence:${workspaceId}:${presences.map((presence) => presence.memberId).join(",")}`,
  Typing: ({ conversationId, threadRootId, memberId }) =>
    `Typing:${conversationId}:${threadRootId ?? ""}:${memberId}`,
  AgentStatus: ({ conversationId, threadRootId, memberId }) =>
    `AgentStatus:${conversationId}:${threadRootId}:${memberId}`,
  CanvasActivity: ({ fileId, memberId }) =>
    `CanvasActivity:${fileId}:${memberId ?? ""}`,
  LinearChanged: ({ issueIds }) => `LinearChanged:${issueIds.join(",")}`,
  AmbientChanged: ({ conversationId, messageId }) =>
    `AmbientChanged:${conversationId}:${messageId}`,
});

const frame =
  <A, I>(schema: Schema.Schema<A, I>) =>
  (data: A) =>
    JSON.stringify(Schema.encodeSync(schema)(data));

const changedFrame = frame(ChatChangedFrame);
const presenceFrame = frame(ChatPresenceFrame);
const typingFrame = frame(ChatTypingFrame);
const agentStatusFrame = frame(ChatAgentStatusFrame);
const canvasFrame = frame(ChatCanvasFrame);
const linearFrame = frame(ChatLinearFrame);
const ambientFrame = frame(ChatAmbientFrame);

const named = (event: string, data: string) => `event: ${event}\ndata: ${data}`;

const line = Match.typeTags<LiveSignal>()({
  Resync: () => "event: resync\ndata: {}",
  Presence: ({ workspaceId, presences }) =>
    named("presence", presenceFrame({ workspaceId, presences })),
  Typing: ({ workspaceId, conversationId, threadRootId, memberId }) =>
    named(
      "typing",
      typingFrame({
        workspaceId,
        conversationId,
        threadRootId: threadRootId ?? null,
        memberId,
      })
    ),
  AgentStatus: ({ _tag, displayName, ...status }) =>
    named(
      "agent-status",
      agentStatusFrame({ ...status, displayName: displayName ?? null })
    ),
  CanvasActivity: ({ workspaceId, fileId, memberId }) =>
    named(
      "canvas",
      canvasFrame({ workspaceId, fileId, memberId: memberId ?? null })
    ),
  LinearChanged: ({ issueIds }) => named("linear", linearFrame({ issueIds })),
  AmbientChanged: ({ _tag, ...changed }) =>
    named("ambient", ambientFrame(changed)),
});

export const chatEventStream = (
  signals: Stream.Stream<ChatHintSignal>,
  visible: (signal: ChatHintSignal) => Effect.Effect<boolean>,
  sessionValid: Effect.Effect<boolean>,
  changed: ChangedFrames
) =>
  liveStream(
    signals.pipe(
      Stream.mapChunks((signals) =>
        Chunk.unsafeFromArray(latestPerKey(key)(signals))
      ),
      Stream.filterEffect(visible),
      Stream.mapEffect((signal) =>
        signal._tag === "Changed"
          ? Effect.map(changed(signal), (frames) =>
              frames.map((data) => `data: ${changedFrame(data)}`)
            )
          : Effect.succeed([line(signal)])
      ),
      Stream.flattenIterables
    ),
    sessionValid
  );

const arrivedIds = (events: ChatChangedFrame["events"]) => {
  const upserted = events
    .flatMap(({ event }) => (event._tag === "message.upserted" ? [event] : []))
    .slice(-ARRIVED_LIMIT);
  return Array.from(
    Map.groupBy(upserted, (event) => event.conversationId),
    ([conversationId, group]) => ({
      conversationId,
      messageIds: group.map((event) => event.messageId),
    })
  );
};

export const changedFrames = (
  member: Member,
  events: typeof ChatEvents.Service,
  reads: Pick<typeof ChatReads.Service, "arrived">
) =>
  Effect.map(
    Effect.flatMap(events.heads(member), (heads) => Ref.make(new Map(heads))),
    (cursors): ChangedFrames =>
      ({ workspaceId, seq }) =>
        Effect.gen(function* () {
          const frames: ChatChangedFrame[] = [];
          let after = (yield* Ref.get(cursors)).get(workspaceId) ?? 0;
          while (seq > after) {
            const listed = yield* events.list(member, workspaceId, after);
            if (Option.isNone(listed)) {
              break;
            }
            const { events: found, through } = listed.value;
            after = through;
            yield* Ref.update(cursors, (current) =>
              new Map(current).set(workspaceId, through)
            );
            if (found.length > 0) {
              const arrived = yield* Effect.forEach(
                arrivedIds(found),
                ({ conversationId, messageIds }) =>
                  reads.arrived(member, conversationId, messageIds),
                { concurrency: "unbounded" }
              );
              frames.push({
                workspaceId,
                seq: through,
                events: found,
                arrived: arrived.flatMap(Option.toArray),
              });
            }
            if (found.length < CHAT_EVENT_PAGE) {
              break;
            }
          }
          return frames;
        }).pipe(Effect.withSpan("ChatEventsApi.changed"))
  );

export const ChatEventsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatEvents",
  (handlers) =>
    Effect.gen(function* () {
      const hints = yield* ChatHints;
      const realtime = yield* ChatRealtime;
      const events = yield* ChatEvents;
      const reads = yield* ChatReads;

      return handlers
        .handle("stream", () =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const sessionValid = yield* sessionCheck(member);
            const visible = yield* realtime.audience(member);
            const body = Stream.unwrapScoped(
              Effect.gen(function* () {
                const signals = yield* hints.subscribe(member.organizationId);
                return chatEventStream(
                  signals,
                  visible,
                  sessionValid,
                  yield* changedFrames(member, events, reads)
                );
              })
            );
            return sseResponse(body);
          }).pipe(Effect.withSpan("ChatEventsApi.stream"))
        )
        .handle("list", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(events.list(member, urlParams.workspaceId, urlParams.after))
          ).pipe(
            Effect.withSpan("ChatEventsApi.list"),
            Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
          )
        );
    })
);
