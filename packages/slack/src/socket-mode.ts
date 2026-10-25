import { Transient } from "@avazal/google-sync/errors";
import { HttpClient, HttpClientRequest } from "@effect/platform";
import {
  Duration,
  Effect,
  Option,
  Redacted,
  Runtime,
  Schedule,
  Schema,
} from "effect";
import { SlackConfig } from "./config";
import { SocketEnvelope } from "./schemas/events";
import { ConnectionsOpen, Envelope } from "./schemas/responses";

const decodeEnvelope = Schema.decodeUnknownOption(
  Schema.parseJson(SocketEnvelope)
);
const decodeOpen = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.extend(Envelope, ConnectionsOpen))
);

const OPEN_BACKOFF = Schedule.exponential("1 second").pipe(
  Schedule.union(Schedule.spaced("30 seconds")),
  Schedule.jittered
);
const RECONNECT_DELAY = Duration.seconds(1);

export type SocketHandler = (payload: unknown) => Effect.Effect<void>;

const openUrl = (apiUrl: string, appToken: Redacted.Redacted) =>
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient;
    const response = yield* http
      .execute(
        HttpClientRequest.post(`${apiUrl}/apps.connections.open`).pipe(
          HttpClientRequest.bearerToken(Redacted.value(appToken))
        )
      )
      .pipe(
        Effect.mapError(
          () => new Transient({ reason: "socket mode open failed" })
        )
      );
    const body = yield* response.text.pipe(
      Effect.mapError(
        () => new Transient({ reason: "socket mode open unread" })
      )
    );
    const opened = decodeOpen(body);
    if (Option.isNone(opened) || !opened.value.ok) {
      return yield* new Transient({ reason: "socket mode open refused" });
    }
    return opened.value.url;
  });

const session = (url: string, handle: SocketHandler) =>
  Effect.gen(function* () {
    const runtime = yield* Effect.runtime<never>();
    const fork = Runtime.runFork(runtime);
    yield* Effect.async<never, Transient>((resume) => {
      const socket = new WebSocket(url);
      socket.addEventListener("message", (event) => {
        const envelope = decodeEnvelope(String(event.data));
        if (Option.isNone(envelope)) {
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
            handle(payload).pipe(
              Effect.catchAllCause((cause) =>
                Effect.logError("socket event failed", cause)
              )
            )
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
    const once = openUrl(config.apiUrl, appToken).pipe(
      Effect.retry(OPEN_BACKOFF),
      Effect.flatMap((url) => session(url, handle)),
      Effect.catchAll((error) =>
        Effect.logInfo("socket mode reconnecting").pipe(
          Effect.annotateLogs({ reason: error.reason })
        )
      ),
      Effect.zipRight(Effect.sleep(RECONNECT_DELAY))
    );
    return yield* Effect.forever(once);
  }).pipe(Effect.withSpan("SocketMode.run"));
