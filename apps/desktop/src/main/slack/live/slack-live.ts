import { randomUUID } from "node:crypto";
import type { SlackReadMark } from "@avazal/schema/chat/api/realtime";
import type { SlackConnectionRef } from "@avazal/schema/chat/connections/connection-ref";
import type { SlackTypingRequest } from "@avazal/schema/desktop/desktop";
import type { SlackBotProfile } from "@avazal/slack/schemas/messages/message";
import {
  Clock,
  Context,
  Duration,
  Effect,
  Either,
  Fiber,
  Layer,
  Match,
  Option,
  Ref,
  Schedule,
  Schema,
  Stream,
  SynchronizedRef,
} from "effect";
import { ImportApi } from "../import/import-api";
import { SlackSnapshotSync } from "../import/sync/snapshot-sync";
import { signedInAs } from "../session/slack-account";
import { isRetryable, type SlackWebError } from "../transport/slack-errors";
import { SlackWeb } from "../transport/web-api";
import {
  BotInfo,
  ephemeralEvent,
  SlackEphemerals,
  unprofiledBot,
} from "./slack-ephemerals";
import {
  type AiAssistantStatus,
  agentStatusIsLive,
  agentStatusSeen,
  decodeFrame,
  type EphemeralChanged,
  type LiveFrame,
  type UserTyping,
} from "./slack-live-frames";
import {
  type LiveSocket,
  SlackSocket,
  type SlackSocketFailed,
} from "./slack-socket";

const TYPING_EVERY_MS = 3000;
const PING_EVERY = Duration.seconds(30);
const SILENT_FOR = Duration.seconds(75);
const RECONNECT = Schedule.exponential("1 second").pipe(
  Schedule.union(Schedule.spaced("1 minute")),
  Schedule.jittered,
  Schedule.resetAfter("5 minutes")
);

const RtmConnect = Schema.Struct({ url: Schema.String });

class AccountMismatch extends Schema.TaggedError<AccountMismatch>()(
  "AccountMismatch",
  {}
) {}

type LiveError = SlackWebError | AccountMismatch | SlackSocketFailed;

const keepsTrying = (result: Either.Either<void, LiveError>) =>
  Either.match(result, {
    onRight: () => true,
    onLeft: (error) =>
      error._tag === "SlackSocketFailed" ||
      (error._tag !== "AccountMismatch" && isRetryable(error)),
  });

interface Live {
  readonly connection: SlackConnectionRef;
  readonly fiber: Fiber.RuntimeFiber<unknown>;
  readonly socket: Ref.Ref<Option.Option<LiveSocket>>;
}

export class SlackLive extends Context.Tag("@avazal/desktop/SlackLive")<
  SlackLive,
  {
    readonly connect: Effect.Effect<void>;
    readonly disconnect: (teamId: string) => Effect.Effect<void>;
    readonly disconnectAll: Effect.Effect<void>;
    readonly typing: (request: SlackTypingRequest) => Effect.Effect<void>;
  }
>() {}

export const SlackLiveLayer = Layer.scoped(
  SlackLive,
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const api = yield* ImportApi;
    const opener = yield* SlackSocket;
    const snapshots = yield* SlackSnapshotSync;
    const ephemerals = yield* SlackEphemerals;
    const scope = yield* Effect.scope;
    const lives = yield* SynchronizedRef.make(new Map<string, Live>());
    const sentAt = new Map<string, number>();
    const profiles = new Map<string, SlackBotProfile>();
    let frameId = 0;

    const frame = (body: Readonly<Record<string, string>>) => {
      frameId += 1;
      return JSON.stringify({ id: frameId, ...body });
    };

    const relayed = <E>(what: string, relay: Effect.Effect<void, E>) =>
      relay.pipe(
        Effect.catchAll((error) =>
          Effect.logDebug(`${what} not relayed`, error)
        )
      );

    const reportTyping = (connection: SlackConnectionRef, event: UserTyping) =>
      event.user === connection.memberId
        ? Effect.void
        : relayed(
            "slack typing",
            api.typingSeen({
              workspaceId: connection.workspaceId,
              channelId: event.channel,
              ...(event.thread_ts === undefined
                ? {}
                : { threadRootId: event.thread_ts }),
              memberId: event.user,
            })
          );

    const reportRead =
      (connection: SlackConnectionRef) => (event: SlackReadMark) =>
        relayed(
          "slack read mark",
          api.readMarked({ workspaceId: connection.workspaceId, event })
        );

    const reportAgentStatus = (
      connection: SlackConnectionRef,
      event: AiAssistantStatus
    ) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        agentStatusIsLive(event, now)
          ? relayed(
              "slack agent status",
              api.agentStatusSeen(
                agentStatusSeen(connection.workspaceId, event)
              )
            )
          : Effect.void
      );

    const botProfile = (teamId: string, event: EphemeralChanged) => {
      const botId = unprofiledBot(event);
      const known = botId === null ? undefined : profiles.get(botId);
      if (botId === null || known !== undefined) {
        return Effect.succeed(known);
      }
      return web.call(teamId, "bots.info", { bot: botId }, BotInfo).pipe(
        Effect.map(({ bot }) => {
          profiles.set(botId, bot);
          return bot;
        }),
        Effect.orElseSucceed(() => undefined)
      );
    };

    const resync = () => Effect.forkScoped(snapshots.syncNow);
    const resyncDrafts = () => Effect.forkScoped(snapshots.sync("drafts"));
    const reportSubscription =
      (connection: SlackConnectionRef) => (event: SlackReadMark) =>
        Effect.zipRight(
          reportRead(connection)(
            typeof event.event_ts === "string" && event.event_ts !== ""
              ? event
              : { ...event, relay_id: randomUUID() }
          ),
          resync()
        );

    const report = (connection: SlackConnectionRef) =>
      Match.type<Exclude<LiveFrame, { type: "goodbye" }>>().pipe(
        Match.discriminatorsExhaustive("type")({
          channel_marked: reportRead(connection),
          group_marked: reportRead(connection),
          im_marked: reportRead(connection),
          mpim_marked: reportRead(connection),
          thread_marked: reportRead(connection),
          user_typing: (event) => reportTyping(connection, event),
          ai_assistant_status: (event) => reportAgentStatus(connection, event),
          pref_change: resync,
          thread_subscribed: reportSubscription(connection),
          thread_unsubscribed: reportSubscription(connection),
          saved_added: resync,
          saved_updated: resync,
          saved_deleted: resync,
          draft_create: resyncDrafts,
          draft_update: resyncDrafts,
          draft_delete: resyncDrafts,
          message: (event) =>
            Effect.flatMap(botProfile(connection.teamId, event), (profile) =>
              ephemerals.publish(
                ephemeralEvent(connection.workspaceId, event, profile)
              )
            ),
        })
      );

    const session = (
      connection: SlackConnectionRef,
      current: Ref.Ref<Option.Option<LiveSocket>>
    ) =>
      Effect.gen(function* () {
        if (!(yield* signedInAs(web, connection))) {
          return yield* new AccountMismatch();
        }
        const { url } = yield* web.call(
          connection.teamId,
          "rtm.connect",
          {},
          RtmConnect
        );
        const socket = yield* opener.open(url);
        yield* Ref.set(current, Option.some(socket));
        yield* Effect.addFinalizer(() => Ref.set(current, Option.none()));
        yield* Effect.forkScoped(
          Effect.forever(
            Effect.zipRight(
              Effect.sleep(PING_EVERY),
              socket.send(frame({ type: "ping" }))
            )
          )
        );
        yield* socket.frames.pipe(
          Stream.timeout(SILENT_FOR),
          Stream.filterMap(decodeFrame),
          Stream.takeWhile(
            (event): event is Exclude<LiveFrame, { type: "goodbye" }> =>
              event.type !== "goodbye"
          ),
          Stream.runForEach(report(connection))
        );
      }).pipe(
        Effect.scoped,
        Effect.withSpan("SlackLive.session", {
          attributes: { teamId: connection.teamId },
        })
      );

    const keep = (
      connection: SlackConnectionRef,
      current: Ref.Ref<Option.Option<LiveSocket>>
    ) =>
      session(connection, current).pipe(
        Effect.either,
        Effect.repeat(
          Schedule.passthrough(Schedule.whileInput(RECONNECT, keepsTrying))
        ),
        Effect.tap((result) =>
          Either.isLeft(result)
            ? Effect.logInfo("slack live connection stopped", result.left)
            : Effect.void
        )
      );

    const start = (connection: SlackConnectionRef) =>
      Effect.gen(function* () {
        const socket = yield* Ref.make(Option.none<LiveSocket>());
        const fiber = yield* Effect.forkIn(
          Effect.ensuring(
            keep(connection, socket),
            SynchronizedRef.update(lives, (map) => {
              const next = new Map(map);
              if (next.get(connection.teamId)?.socket === socket) {
                next.delete(connection.teamId);
              }
              return next;
            })
          ),
          scope
        );
        return { connection, fiber, socket } satisfies Live;
      });

    const connect = Effect.gen(function* () {
      const connections = yield* api.connections.pipe(
        Effect.orElseSucceed((): readonly SlackConnectionRef[] => [])
      );
      yield* SynchronizedRef.updateEffect(lives, (map) =>
        Effect.gen(function* () {
          const next = new Map(map);
          for (const connection of connections) {
            if (!next.has(connection.teamId)) {
              next.set(connection.teamId, yield* start(connection));
            }
          }
          return next;
        })
      );
    }).pipe(Effect.withSpan("SlackLive.connect"));

    const stop = (keepIt: (teamId: string) => boolean) =>
      Effect.flatMap(
        SynchronizedRef.modify(lives, (map) => {
          const gone = [...map].filter(([teamId]) => !keepIt(teamId));
          const next = new Map(map);
          for (const [teamId] of gone) {
            next.delete(teamId);
          }
          return [gone.map(([, live]) => live.fiber), next] as const;
        }),
        (fibers) => Fiber.interruptAll(fibers)
      );

    const typing = (request: SlackTypingRequest) =>
      Effect.gen(function* () {
        const live = [...(yield* SynchronizedRef.get(lives)).values()].find(
          (entry) => entry.connection.workspaceId === request.workspaceId
        );
        const socket = live === undefined ? Option.none() : yield* live.socket;
        if (Option.isNone(socket)) {
          return;
        }
        const key = `${request.conversationId}:${request.threadRootId ?? ""}`;
        const now = yield* Clock.currentTimeMillis;
        if (
          now - (sentAt.get(key) ?? Number.NEGATIVE_INFINITY) <
          TYPING_EVERY_MS
        ) {
          return;
        }
        sentAt.set(key, now);
        yield* socket.value.send(
          frame({
            type: "typing",
            channel: request.conversationId,
            ...(request.threadRootId === null
              ? {}
              : { thread_ts: request.threadRootId }),
          })
        );
      }).pipe(Effect.withSpan("SlackLive.typing"));

    return SlackLive.of({
      connect,
      disconnect: (teamId) => stop((id) => id !== teamId),
      disconnectAll: stop(() => false),
      typing,
    });
  })
);
