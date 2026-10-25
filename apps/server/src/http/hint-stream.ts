import { Auth } from "@avazal/auth";
import { HttpServerRequest, HttpServerResponse } from "@effect/platform";
import { Chunk, Effect, Stream } from "effect";

const HEARTBEAT = "25 seconds";
const COALESCE_WINDOW = "250 millis";
const COALESCE_LIMIT = 1024;
const RECONNECT_MS = 3000;

export interface HintFormat<Signal> {
  readonly key: (signal: Signal) => string;
  readonly line: (signal: Signal) => string;
  readonly visible?: (signal: Signal) => Effect.Effect<boolean>;
}

const sse = (line: string) => `${line}\n\n`;

const latestPerKey =
  <Signal>(key: (signal: Signal) => string) =>
  (signals: Chunk.Chunk<Signal>) => [
    ...new Map(
      Chunk.toReadonlyArray(signals).map((signal) => [key(signal), signal])
    ).values(),
  ];

export const hintStream = <Signal>(
  signals: Stream.Stream<Signal>,
  format: HintFormat<Signal>,
  sessionValid: Effect.Effect<boolean>
) =>
  Stream.make(sse(`: connected\nretry: ${RECONNECT_MS}`)).pipe(
    Stream.concat(
      Stream.merge(
        signals.pipe(
          Stream.groupedWithin(COALESCE_LIMIT, COALESCE_WINDOW),
          Stream.mapConcat(latestPerKey(format.key)),
          Stream.filterEffect(format.visible ?? (() => Effect.succeed(true))),
          Stream.map((signal) => sse(format.line(signal)))
        ),
        Stream.tick(HEARTBEAT).pipe(
          Stream.mapEffect(() => sessionValid),
          Stream.takeWhile(Boolean),
          Stream.map(() => sse(": ping"))
        ),
        { haltStrategy: "either" }
      )
    )
  );

export const sseResponse = <E>(body: Stream.Stream<string, E>) =>
  HttpServerResponse.stream(body.pipe(Stream.encodeText), {
    contentType: "text/event-stream",
    headers: { "cache-control": "no-cache", "x-accel-buffering": "no" },
  });

export const sessionCheck = (userId: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const headers = new Headers(
      (yield* HttpServerRequest.HttpServerRequest).headers
    );
    return Effect.tryPromise(() => auth.api.getSession({ headers })).pipe(
      Effect.map((current) => current?.user.id === userId),
      Effect.orElseSucceed(() => false)
    );
  });
