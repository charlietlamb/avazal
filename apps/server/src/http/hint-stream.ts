import { Auth } from "@avazal/auth";
import { Membership } from "@avazal/auth/membership/membership";
import { ErrorResponseSchema } from "@avazal/schema/api/api";
import type { Member } from "@avazal/schema/principal";
import { HttpServerRequest, HttpServerResponse } from "@effect/platform";
import { Chunk, Effect, Option, Schema, Stream } from "effect";

const KEEPALIVE = "5 seconds";
const SESSION_TTL = "25 seconds";
const COALESCE_WINDOW = "250 millis";
const COALESCE_LIMIT = 1024;
const RECONNECT_MS = 3000;
const LOOKUP_RETRY_SECONDS = 5;

export type SessionState = "valid" | "invalid" | "unavailable";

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

const untilInvalid =
  (sessionState: Effect.Effect<SessionState>) =>
  (lines: Stream.Stream<string>) =>
    Stream.unwrap(
      Effect.map(Effect.cachedWithTTL(sessionState, SESSION_TTL), (state) =>
        lines.pipe(
          Stream.mapEffect((line) =>
            Effect.map(state, (current) =>
              current === "invalid" ? Option.none() : Option.some(line)
            )
          ),
          Stream.takeWhile(Option.isSome),
          Stream.map((line) => line.value)
        )
      )
    );

export const liveStream = (
  lines: Stream.Stream<string>,
  sessionState: Effect.Effect<SessionState>
) =>
  Stream.make(sse(`: connected\nretry: ${RECONNECT_MS}`)).pipe(
    Stream.concat(
      Stream.merge(
        lines.pipe(untilInvalid(sessionState), Stream.map(sse)),
        keepalive,
        { haltStrategy: "either" }
      )
    )
  );

export const hintStream = <Signal>(
  signals: Stream.Stream<Signal>,
  format: HintFormat<Signal>,
  sessionState: Effect.Effect<SessionState>
) =>
  liveStream(
    signals.pipe(
      Stream.groupedWithin(COALESCE_LIMIT, COALESCE_WINDOW),
      Stream.mapConcat(latestPerKey(format.key)),
      Stream.filterEffect(format.visible ?? (() => Effect.succeed(true))),
      Stream.map(format.line)
    ),
    sessionState
  );

const refusal = (
  status: number,
  error: string,
  headers: Record<string, string> = {}
) =>
  HttpServerResponse.unsafeJson(
    Schema.encodeSync(ErrorResponseSchema)({ error }),
    { status, headers }
  );

const REFUSED = {
  invalid: refusal(401, "Session expired"),
  unavailable: refusal(503, "Session check unavailable", {
    "retry-after": String(LOOKUP_RETRY_SECONDS),
  }),
};

export const sseResponse = <E>(
  body: Stream.Stream<string, E>,
  sessionState: Effect.Effect<SessionState>
) =>
  Effect.map(sessionState, (state) =>
    state === "valid"
      ? HttpServerResponse.stream(body.pipe(Stream.encodeText), {
          contentType: "text/event-stream",
          headers: { "cache-control": "no-cache", "x-accel-buffering": "no" },
        })
      : REFUSED[state]
  );

const stateOf = (ok: boolean): SessionState => (ok ? "valid" : "invalid");

export const sessionCheck = (member: Member) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const membership = yield* Membership;
    const headers = new Headers(
      (yield* HttpServerRequest.HttpServerRequest).headers
    );
    const sameSession = Effect.map(
      Effect.tryPromise(() => auth.api.getSession({ headers })),
      (current) =>
        stateOf(
          current?.user.id === member.userId &&
            current.session.activeOrganizationId === member.organizationId
        )
    );
    const stillMember = Effect.map(
      membership.lookup(member.userId, member.organizationId),
      (found) => stateOf(Option.isSome(found))
    );
    return Effect.flatMap(sameSession, (state) =>
      state === "valid" ? stillMember : Effect.succeed(state)
    ).pipe(
      Effect.catchAllCause((cause) =>
        Effect.as(
          Effect.logWarning("sse session check failed", cause),
          "unavailable" as const
        )
      )
    );
  });
