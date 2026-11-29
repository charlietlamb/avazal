import {
  ChatEvents,
  type ChatEventsShape,
} from "@avazal/chat/repositories/chat-events";
import {
  ChatReads,
  type ChatReadsShape,
} from "@avazal/chat/repositories/chat-reads";
import {
  type ChatHintSignal,
  ChatHints,
} from "@avazal/chat/services/chat-hints";
import { ChatRealtime } from "@avazal/chat/services/realtime";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  ChatAgentStatusFrame,
  ChatCanvasFrame,
  ChatChangedFrame,
  ChatLinearFrame,
  ChatPresenceFrame,
  ChatTypingFrame,
} from "@avazal/schema/chat/live-events";
import { CurrentMember, type Session } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import {
  Cache,
  Chunk,
  Data,
  Duration,
  Effect,
  identity,
  Match,
  Option,
  Ref,
  Schema,
  Stream,
} from "effect";
import { found } from "../../http/api-errors";
import {
  latestPerKey,
  liveStream,
  sessionCheck,
  sseResponse,
} from "../../http/hint-stream";

const LOOKBACK = 100;
const ARRIVED_LIMIT = 20;
const SHARED_READS = 64;
const SHARED_READ_TTL = Duration.seconds(5);

type ChangedSignal = Extract<ChatHintSignal, { _tag: "Changed" }>;
type LiveSignal = Exclude<ChatHintSignal, ChangedSignal>;

export type ChangedFrames = (
  signal: ChangedSignal
) => Effect.Effect<Option.Option<ChatChangedFrame>>;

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
          ? Effect.map(
              changed(signal),
              Option.map((data) => `data: ${changedFrame(data)}`)
            )
          : Effect.succeedSome(line(signal))
      ),
      Stream.filterMap(identity)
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

interface ChangedKey extends Session {
  readonly after: number;
  readonly seq: number;
  readonly workspaceId: ChatWorkspaceId;
}

interface ChangedRead {
  readonly frame: Option.Option<ChatChangedFrame>;
  readonly latest: number;
}

const readChanged =
  (events: ChatEventsShape, reads: ChatReadsShape) =>
  ({ organizationId, userId, workspaceId, after, seq }: ChangedKey) =>
    Effect.gen(function* () {
      const session = { organizationId, userId };
      const listed = yield* events.list(session, workspaceId, after);
      if (Option.isNone(listed)) {
        return Option.none<ChangedRead>();
      }
      const { events: found, through } = listed.value;
      const latest = Math.max(seq, through);
      if (found.length === 0) {
        return Option.some<ChangedRead>({ frame: Option.none(), latest });
      }
      const arrived = yield* Effect.forEach(
        arrivedIds(found),
        ({ conversationId, messageIds }) =>
          reads.arrived(session, conversationId, messageIds),
        { concurrency: "unbounded" }
      );
      return Option.some<ChangedRead>({
        latest,
        frame: Option.some({
          workspaceId,
          seq: latest,
          events: found,
          arrived: arrived.flatMap(Option.toArray),
        }),
      });
    }).pipe(Effect.withSpan("ChatEventsApi.changed"));

export const sharedChangedFrames = (
  events: ChatEventsShape,
  reads: ChatReadsShape
) =>
  Effect.map(
    Cache.make({
      capacity: SHARED_READS,
      timeToLive: SHARED_READ_TTL,
      lookup: readChanged(events, reads),
    }),
    (shared) => (session: Session) =>
      Effect.map(
        Ref.make(new Map<ChatWorkspaceId, number>()),
        (cursors): ChangedFrames =>
          ({ workspaceId, seq }) =>
            Effect.gen(function* () {
              const after =
                (yield* Ref.get(cursors)).get(workspaceId) ??
                Math.max(0, seq - LOOKBACK);
              if (seq <= after) {
                return Option.none();
              }
              const read = yield* shared.get(
                Data.struct({
                  organizationId: session.organizationId,
                  userId: session.userId,
                  workspaceId,
                  after,
                  seq,
                })
              );
              if (Option.isNone(read)) {
                return Option.none();
              }
              yield* Ref.update(cursors, (current) =>
                new Map(current).set(workspaceId, read.value.latest)
              );
              return read.value.frame;
            })
      )
  );

export const ChatEventsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatEvents",
  (handlers) =>
    Effect.gen(function* () {
      const hints = yield* ChatHints;
      const realtime = yield* ChatRealtime;
      const events = yield* ChatEvents;
      const changedFor = yield* sharedChangedFrames(events, yield* ChatReads);

      return handlers
        .handle("stream", () =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const sessionValid = yield* sessionCheck(member);
            const changed = yield* changedFor(member);
            const body = Stream.unwrapScoped(
              Effect.map(hints.subscribe(member.organizationId), (signals) =>
                chatEventStream(
                  signals,
                  realtime.audience(member),
                  sessionValid,
                  changed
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
            Effect.withSpan("ChatEventsApi.list"),
            Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
          )
        );
    })
);
