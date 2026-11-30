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
import {
  ChatRealtime,
  type ChatRealtimeShape,
} from "@avazal/chat/services/realtime";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CHAT_EVENT_PAGE } from "@avazal/schema/chat/api/events";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  ChatAgentStatusFrame,
  ChatAmbientFrame,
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
  type SessionState,
  sessionCheck,
  sseResponse,
} from "../../http/hint-stream";

const ARRIVED_LIMIT = 20;
const SHARED_PAGES = 64;
const SHARED_PAGE_TTL = Duration.seconds(5);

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

const encodeChanged = frame(ChatChangedFrame);
const encodedChanged = new WeakMap<ChatChangedFrame, string>();

const changedFrame = (data: ChatChangedFrame) => {
  const encoded = encodedChanged.get(data) ?? encodeChanged(data);
  encodedChanged.set(data, encoded);
  return encoded;
};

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
  sessionState: Effect.Effect<SessionState>,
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
    sessionState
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

type ArrivedReads = Pick<ChatReadsShape, "arrived">;

type Audience = ChatRealtimeShape["audience"];

interface PageKey extends Session {
  readonly after: number;
  readonly seq: number;
  readonly workspaceId: ChatWorkspaceId;
}

interface Page {
  readonly frame: Option.Option<ChatChangedFrame>;
  readonly full: boolean;
  readonly through: number;
}

const readPage =
  (events: ChatEventsShape, reads: ArrivedReads, audience: Audience) =>
  ({ organizationId, userId, workspaceId, after, seq }: PageKey) =>
    Effect.gen(function* () {
      const session = { organizationId, userId };
      const visible = yield* Effect.flatMap(audience(session), (check) =>
        check({ _tag: "Changed", workspaceId, seq })
      );
      if (!visible) {
        return Option.none<Page>();
      }
      const listed = yield* events.list(session, workspaceId, after);
      if (Option.isNone(listed)) {
        return Option.none<Page>();
      }
      const { events: found, through } = listed.value;
      const arrived = yield* Effect.forEach(
        arrivedIds(found),
        ({ conversationId, messageIds }) =>
          reads.arrived(session, conversationId, messageIds),
        { concurrency: "unbounded" }
      );
      return Option.some<Page>({
        through,
        full: found.length >= CHAT_EVENT_PAGE,
        frame:
          found.length === 0
            ? Option.none()
            : Option.some({
                workspaceId,
                seq: through,
                events: found,
                arrived: arrived.flatMap(Option.toArray),
              }),
      });
    });

const followPages =
  (
    pages: Cache.Cache<PageKey, Option.Option<Page>>,
    session: Session,
    cursors: Ref.Ref<Map<ChatWorkspaceId, number>>
  ): ChangedFrames =>
  ({ workspaceId, seq }) =>
    Effect.gen(function* () {
      const frames: ChatChangedFrame[] = [];
      let after = (yield* Ref.get(cursors)).get(workspaceId) ?? 0;
      while (seq > after) {
        const page = yield* pages.get(
          Data.struct({
            organizationId: session.organizationId,
            userId: session.userId,
            workspaceId,
            after,
            seq,
          })
        );
        if (Option.isNone(page)) {
          break;
        }
        const { frame, full, through } = page.value;
        after = through;
        yield* Ref.update(cursors, (current) =>
          new Map(current).set(workspaceId, through)
        );
        frames.push(...Option.toArray(frame));
        if (!full) {
          break;
        }
      }
      return frames;
    }).pipe(Effect.withSpan("ChatEventsApi.changed"));

export const sharedChangedFrames = (
  events: ChatEventsShape,
  reads: ArrivedReads,
  audience: Audience
) =>
  Effect.map(
    Cache.make({
      capacity: SHARED_PAGES,
      timeToLive: SHARED_PAGE_TTL,
      lookup: readPage(events, reads, audience),
    }),
    (pages) => (session: Session) =>
      Effect.map(
        Effect.flatMap(events.heads(session), (heads) =>
          Ref.make(new Map(heads))
        ),
        (cursors) => followPages(pages, session, cursors)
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
      const changedFor = yield* sharedChangedFrames(
        events,
        yield* ChatReads,
        realtime.audience
      );

      return handlers
        .handle("stream", () =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const sessionState = yield* sessionCheck(member);
            const visible = yield* realtime.audience(member);
            const body = Stream.unwrapScoped(
              Effect.gen(function* () {
                const signals = yield* hints.subscribe(member.organizationId);
                return chatEventStream(
                  signals,
                  visible,
                  sessionState,
                  yield* changedFor(member)
                );
              })
            );
            return yield* sseResponse(body, sessionState);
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
