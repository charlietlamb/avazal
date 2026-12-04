import { Auth } from "@avazal/auth";
import { Membership } from "@avazal/auth/membership/membership";
import { ErrorResponseSchema } from "@avazal/schema/api/api";
import type { Member } from "@avazal/schema/principal";
import { HttpServerRequest, HttpServerResponse } from "@effect/platform";
import {
  Cache,
  Chunk,
  Context,
  Data,
  Effect,
  Layer,
  Option,
  Schema,
  Stream,
} from "effect";
import { Shutdown } from "./drain";

const KEEPALIVE = "5 seconds";
const SESSION_TTL = "25 seconds";
const SESSION_CAPACITY = 10_000;
const COALESCE_WINDOW = "250 millis";
const COALESCE_LIMIT = 1024;
const RECONNECT_MS = 3000;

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

const refusal = (status: number, error: string) =>
  HttpServerResponse.unsafeJson(
    Schema.encodeSync(ErrorResponseSchema)({ error }),
    { status }
  );

const REFUSED = {
  invalid: refusal(401, "Session expired"),
  unavailable: refusal(503, "Session check unavailable"),
};

export const sseResponse = <E>(
  body: Stream.Stream<string, E>,
  sessionState: Effect.Effect<SessionState>
) =>
  Effect.gen(function* () {
    const state = yield* sessionState;
    if (state !== "valid") {
      return REFUSED[state];
    }
    const shutdown = yield* Effect.serviceOption(Shutdown);
    const live = Option.match(shutdown, {
      onNone: () => body,
      onSome: (signal) => Stream.interruptWhenDeferred(body, signal),
    });
    return HttpServerResponse.stream(live.pipe(Stream.encodeText), {
      contentType: "text/event-stream",
      headers: { "cache-control": "no-cache", "x-accel-buffering": "no" },
    });
  });

const stateOf = (ok: boolean): SessionState => (ok ? "valid" : "invalid");

interface SessionKey {
  readonly authorization: string;
  readonly cookie: string;
  readonly organizationId: Member["organizationId"];
  readonly userId: Member["userId"];
}

export class SseSessions extends Context.Tag("@avazal/server/SseSessions")<
  SseSessions,
  Cache.Cache<SessionKey, SessionState>
>() {}

export const SseSessionsLive = Layer.effect(
  SseSessions,
  Effect.gen(function* () {
    const auth = yield* Auth;
    const membership = yield* Membership;
    const check = ({
      authorization,
      cookie,
      organizationId,
      userId,
    }: SessionKey) => {
      const headers = new Headers({ authorization, cookie });
      const sameSession = Effect.map(
        Effect.tryPromise(() =>
          auth.api.getSession({ headers, query: { disableCookieCache: true } })
        ),
        (current) =>
          stateOf(
            current?.user.id === userId &&
              current.session.activeOrganizationId === organizationId
          )
      );
      const stillMember = Effect.map(
        membership.lookup(userId, organizationId),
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
    };
    return yield* Cache.make({
      capacity: SESSION_CAPACITY,
      timeToLive: SESSION_TTL,
      lookup: check,
    });
  })
);

export const sessionCheck = ({ organizationId, userId }: Member) =>
  Effect.gen(function* () {
    const sessions = yield* SseSessions;
    const { headers } = yield* HttpServerRequest.HttpServerRequest;
    return sessions.get(
      Data.struct({
        authorization: headers.authorization ?? "",
        cookie: headers.cookie ?? "",
        organizationId,
        userId,
      })
    );
  });
