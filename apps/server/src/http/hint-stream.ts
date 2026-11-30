import { Auth } from "@avazal/auth";
import { Membership } from "@avazal/auth/membership/membership";
import type { Member } from "@avazal/schema/principal";
import { HttpServerRequest, HttpServerResponse } from "@effect/platform";
import { Chunk, Effect, Option, Stream } from "effect";

const KEEPALIVE = "5 seconds";
const SESSION_TTL = "25 seconds";
const COALESCE_WINDOW = "250 millis";
const COALESCE_LIMIT = 1024;
const RECONNECT_MS = 3000;

export interface HintFormat<Signal> {
  readonly key: (signal: Signal) => string;
  readonly line: (signal: Signal) => string;
  readonly visible?: (signal: Signal) => Effect.Effect<boolean>;
}

const sse = (line: string) => `${line}\n\n`;

export const latestPerKey =
  <Signal>(key: (signal: Signal) => string) =>
  (signals: Chunk.Chunk<Signal>) => [
    ...new Map(
      Chunk.toReadonlyArray(signals).map((signal) => [key(signal), signal])
    ).values(),
  ];

const keepalive = Stream.tick(KEEPALIVE).pipe(Stream.as(sse(": ping")));

const whileValid =
  (sessionValid: Effect.Effect<boolean>) => (lines: Stream.Stream<string>) =>
    Stream.unwrap(
      Effect.map(Effect.cachedWithTTL(sessionValid, SESSION_TTL), (valid) =>
        lines.pipe(
          Stream.mapEffect((line) =>
            Effect.map(valid, (ok) => (ok ? Option.some(line) : Option.none()))
          ),
          Stream.takeWhile(Option.isSome),
          Stream.map((line) => line.value)
        )
      )
    );

export const liveStream = (
  lines: Stream.Stream<string>,
  sessionValid: Effect.Effect<boolean>
) =>
  Stream.make(sse(`: connected\nretry: ${RECONNECT_MS}`)).pipe(
    Stream.concat(
      Stream.merge(
        lines.pipe(whileValid(sessionValid), Stream.map(sse)),
        keepalive,
        { haltStrategy: "either" }
      )
    )
  );

export const hintStream = <Signal>(
  signals: Stream.Stream<Signal>,
  format: HintFormat<Signal>,
  sessionValid: Effect.Effect<boolean>
) =>
  liveStream(
    signals.pipe(
      Stream.groupedWithin(COALESCE_LIMIT, COALESCE_WINDOW),
      Stream.mapConcat(latestPerKey(format.key)),
      Stream.filterEffect(format.visible ?? (() => Effect.succeed(true))),
      Stream.map(format.line)
    ),
    sessionValid
  );

const STALE_SESSION_RETRY_SECONDS = 5;

export const sseResponse = <E>(
  body: Stream.Stream<string, E>,
  sessionValid: Effect.Effect<boolean>
) =>
  Effect.map(sessionValid, (valid) =>
    valid
      ? HttpServerResponse.stream(body.pipe(Stream.encodeText), {
          contentType: "text/event-stream",
          headers: { "cache-control": "no-cache", "x-accel-buffering": "no" },
        })
      : HttpServerResponse.empty({
          status: 503,
          headers: { "retry-after": String(STALE_SESSION_RETRY_SECONDS) },
        })
  );

export const sessionCheck = (member: Member) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const membership = yield* Membership;
    const headers = new Headers(
      (yield* HttpServerRequest.HttpServerRequest).headers
    );
    const sameSession = Effect.tryPromise(() =>
      auth.api.getSession({ headers })
    ).pipe(
      Effect.map(
        (current) =>
          current?.user.id === member.userId &&
          current.session.activeOrganizationId === member.organizationId
      ),
      Effect.tapErrorCause((cause) =>
        Effect.logWarning("sse session check failed", cause)
      ),
      Effect.orElseSucceed(() => false)
    );
    const stillMember = Effect.map(
      membership.lookup(member.userId, member.organizationId),
      Option.isSome
    );
    return Effect.zipWith(
      sameSession,
      stillMember,
      (session, live) => session && live
    );
  });
