import { Transient } from "@avazal/schema/providers/errors";
import {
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

const session = (url: string, handle: SocketHandler, fork: Fork) =>
  Effect.async<never, Transient>((resume) => {
    const socket = new WebSocket(url);
    socket.addEventListener("message", (event) => {
      const envelope = decodeEnvelope(String(event.data));
      if (Option.isNone(envelope)) {
        fork(Effect.logWarning("socket frame undecodable"));
        return;
      }
      const { envelope_id: envelopeId, type, payload } = envelope.value;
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

export const runSocketMode = (handle: SocketHandler) =>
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
        Effect.flip(session(url, handle, fork))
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
