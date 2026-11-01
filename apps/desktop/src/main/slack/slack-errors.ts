import { Duration, Effect, Option, Schedule, Schema } from "effect";
import type { SlackResponse } from "./slack-transport";

const RETRIES = 5;
const TRANSIENT_DELAY = Duration.seconds(1);
const DEFAULT_RETRY_AFTER = Duration.seconds(5);
const AUTH_ERRORS: ReadonlySet<string> = new Set([
  "not_authed",
  "invalid_auth",
  "token_revoked",
  "token_expired",
  "account_inactive",
]);

export class SlackSignedOut extends Schema.TaggedError<SlackSignedOut>()(
  "SlackSignedOut",
  {}
) {}

export class SlackAuthExpired extends Schema.TaggedError<SlackAuthExpired>()(
  "SlackAuthExpired",
  { error: Schema.String }
) {}

export class SlackRateLimited extends Schema.TaggedError<SlackRateLimited>()(
  "SlackRateLimited",
  { method: Schema.String, retryAfterMs: Schema.Number }
) {}

export class SlackCallFailed extends Schema.TaggedError<SlackCallFailed>()(
  "SlackCallFailed",
  { method: Schema.String, error: Schema.String, transient: Schema.Boolean }
) {}

export type SlackWebError =
  | SlackSignedOut
  | SlackAuthExpired
  | SlackRateLimited
  | SlackCallFailed;

const Envelope = Schema.Struct({
  ok: Schema.optional(Schema.Boolean),
  error: Schema.optional(Schema.String),
});

const decodeEnvelope = Schema.decodeUnknownOption(Envelope);

export const classify = (
  method: string,
  response: SlackResponse
): Effect.Effect<
  unknown,
  SlackAuthExpired | SlackRateLimited | SlackCallFailed
> => {
  const envelope = Option.getOrElse(decodeEnvelope(response.json), () => ({
    ok: undefined,
    error: undefined,
  }));
  if (response.status === 429 || envelope.error === "ratelimited") {
    return Effect.fail(
      new SlackRateLimited({
        method,
        retryAfterMs:
          response.retryAfterMs ?? Duration.toMillis(DEFAULT_RETRY_AFTER),
      })
    );
  }
  if (!response.ok) {
    return Effect.fail(
      new SlackCallFailed({
        method,
        error: `http_${response.status}`,
        transient: response.status === 0 || response.status >= 500,
      })
    );
  }
  if (envelope.ok !== true) {
    const error = envelope.error ?? "unknown";
    return Effect.fail(
      AUTH_ERRORS.has(error)
        ? new SlackAuthExpired({ error })
        : new SlackCallFailed({ method, error, transient: false })
    );
  }
  return Effect.succeed(response.json);
};

export const isRetryable = (error: SlackWebError) =>
  error._tag === "SlackRateLimited" ||
  (error._tag === "SlackCallFailed" && error.transient);

export const backoff = Schedule.identity<SlackWebError>().pipe(
  Schedule.addDelay((error) =>
    error._tag === "SlackRateLimited" ? Duration.zero : TRANSIENT_DELAY
  ),
  Schedule.intersect(Schedule.recurs(RETRIES))
);
