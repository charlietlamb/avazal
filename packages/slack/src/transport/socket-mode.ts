import { Transient } from "@avazal/schema/providers/errors";
import {
  Clock,
  Duration,
  Effect,
  type Fiber,
  FiberSet,
  Option,
  Predicate,
  type Redacted,
  Schedule,
  Schema,
} from "effect";
import { SlackConfig } from "../config";
import { SocketEnvelope } from "../schemas/events/events";
import { ConnectionsOpen } from "../schemas/responses";
import { SlackWire } from "./wire";

const decodeEnvelope = Schema.decodeUnknownOption(
  Schema.parseJson(SocketEnvelope)
);

const OPEN_BACKOFF = Schedule.exponential("1 second").pipe(
  Schedule.union(Schedule.spaced("30 seconds")),
  Schedule.jittered
);
const RECONNECT_BACKOFF = Schedule.exponential("1 second").pipe(
  Schedule.union(Schedule.spaced("1 minute")),
  Schedule.jittered
);
const HEALTHY_AFTER = Duration.minutes(1);

export type SocketHandler = (payload: unknown) => Effect.Effect<void>;

export type InteractiveHandler = (payload: unknown) => Effect.Effect<unknown>;

const INTERACTIVE_REPLY_BUDGET = Duration.millis(2500);

const noReply: InteractiveHandler = () => Effect.succeed(undefined);

type Fork = <A, E>(effect: Effect.Effect<A, E>) => Fiber.RuntimeFiber<A, E>;

const openUrl = (appToken: Redacted.Redacted) =>
  Effect.flatMap(SlackWire, (wire) =>
    wire.call("apps.connections.open", {}, ConnectionsOpen, {
      token: appToken,
      teamId: null,
    })
  ).pipe(
    Effect.map(({ url }) => url),
    Effect.mapError(
      (error) =>
        new Transient({ reason: `socket mode open failed: ${error._tag}` })
    )
  );

const InteractionKey = Schema.Struct({
  type: Schema.optional(Schema.String),
  callback_id: Schema.optional(Schema.String),
  actions: Schema.optional(
    Schema.Array(Schema.Struct({ action_id: Schema.String }))
  ),
  view: Schema.optional(
    Schema.Struct({ callback_id: Schema.optional(Schema.String) })
  ),
});

const decodeKey = Schema.decodeUnknownOption(InteractionKey);

const actionIdOf = (payload: unknown) =>
  Option.match(decodeKey(payload), {
    onNone: () => "unknown",
    onSome: (key) =>
      key.actions?.[0]?.action_id ??
      key.view?.callback_id ??
      key.callback_id ??
      key.type ??
      "unknown",
  });

const lateAck = (payload: unknown, startedAt: number) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) =>
    Effect.logWarning("socket interaction acked empty after 2.5s").pipe(
      Effect.annotateLogs({
        actionId: actionIdOf(payload),
        elapsedMs: now - startedAt,
      })
    )
  );

export const replyTo = (
  interactive: InteractiveHandler,
  payload: unknown
): Effect.Effect<unknown> =>
  Effect.flatMap(Clock.currentTimeMillis, (startedAt) =>
    interactive(payload).pipe(
      Effect.timeoutTo({
        duration: INTERACTIVE_REPLY_BUDGET,
        onSuccess: Effect.succeed,
        onTimeout: () => Effect.as(lateAck(payload, startedAt), undefined),
      })
    )
  ).pipe(
    Effect.flatten,
    Effect.catchAllCause((cause) =>
      Effect.as(Effect.logError("socket interaction failed", cause), undefined)
    )
  );

const session = (
  url: string,
  handle: SocketHandler,
  interactive: InteractiveHandler,
  fork: Fork
) =>
  Effect.async<never, Transient>((resume) => {
    const socket = new WebSocket(url);
    socket.addEventListener("message", (event) => {
      const envelope = decodeEnvelope(String(event.data));
      if (Option.isNone(envelope)) {
        fork(Effect.logWarning("socket frame undecodable"));
        return;
      }
      const { envelope_id: envelopeId, type, payload } = envelope.value;
      if (type === "interactive" && envelopeId !== undefined) {
        fork(
          Effect.map(replyTo(interactive, payload), (reply) =>
            socket.send(
              JSON.stringify(
                reply === undefined
                  ? { envelope_id: envelopeId }
                  : { envelope_id: envelopeId, payload: reply }
              )
            )
          )
        );
        return;
      }
      if (envelopeId !== undefined) {
        socket.send(JSON.stringify({ envelope_id: envelopeId }));
      }
      if (type === "disconnect") {
        socket.close();
        return;
      }
      if (type === "events_api") {
        fork(
          Predicate.isRecord(payload)
            ? handle(payload).pipe(
                Effect.catchAllCause((cause) =>
                  Effect.logError("socket event failed", cause)
                )
              )
            : Effect.logWarning("socket event without payload")
        );
      }
    });
    socket.addEventListener("open", () => {
      fork(Effect.logInfo("socket mode connected"));
    });
    socket.addEventListener("close", () =>
      resume(Effect.fail(new Transient({ reason: "socket closed" })))
    );
    return Effect.sync(() => socket.close());
  });

export const runSocketMode = (
  handle: SocketHandler,
  interactive: InteractiveHandler = noReply
) =>
  Effect.gen(function* () {
    const config = yield* SlackConfig;
    if (Option.isNone(config.appToken)) {
      return yield* Effect.logWarning(
        "socket mode enabled without SLACK_APP_TOKEN"
      );
    }
    const appToken = config.appToken.value;
    const fork = yield* FiberSet.makeRuntime<never>();
    const reconnect = yield* Schedule.driver(RECONNECT_BACKOFF);
    const once = Effect.gen(function* () {
      const url = yield* openUrl(appToken).pipe(
        Effect.retry(OPEN_BACKOFF),
        Effect.orDie
      );
      const [lasted, closed] = yield* Effect.timed(
        Effect.flip(session(url, handle, interactive, fork))
      );
      if (Duration.greaterThanOrEqualTo(lasted, HEALTHY_AFTER)) {
        yield* reconnect.reset;
      }
      yield* Effect.logInfo("socket mode reconnecting").pipe(
        Effect.annotateLogs({ reason: closed.reason })
      );
      yield* Effect.ignore(reconnect.next(undefined));
    });
    return yield* Effect.forever(once);
  }).pipe(Effect.scoped, Effect.withSpan("SocketMode.run"));
