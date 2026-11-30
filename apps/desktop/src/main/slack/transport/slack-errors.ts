import {
  type SlackFailure,
  SlackNotDone,
  SlackUnconfirmed,
} from "@avazal/schema/desktop/slack/slack-failure";
import { Envelope } from "@avazal/slack/schemas/responses";
import {
  SLACK_AUTH_ERRORS,
  SLACK_TRANSIENT_ERRORS,
} from "@avazal/slack/transport/error-codes";
import { Duration, Effect, Option, Schedule, Schema } from "effect";
import type { SlackResponse } from "./slack-transport";

const RETRIES = 5;
const TRANSIENT_DELAY = Duration.seconds(1);
const DEFAULT_RETRY_AFTER = Duration.seconds(5);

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

const decodeEnvelope = Schema.decodeUnknownOption(
  Schema.partial(Envelope.pick("ok", "error"))
);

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
      SLACK_AUTH_ERRORS.has(error)
        ? new SlackAuthExpired({ error })
        : new SlackCallFailed({
            method,
            error,
            transient: SLACK_TRANSIENT_ERRORS.has(error),
          })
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

const RESPONSE_UNREADABLE = "decode";

const definitelyNotDone = (error: SlackWebError) => {
  switch (error._tag) {
    case "SlackSignedOut":
    case "SlackAuthExpired":
      return true;
    case "SlackRateLimited":
      return false;
    default:
      return !(error.transient || error.error === RESPONSE_UNREADABLE);
  }
};

const reasonOf = (error: SlackWebError) => {
  switch (error._tag) {
    case "SlackSignedOut":
      return "no Slack session";
    case "SlackRateLimited":
      return "Slack is rate limiting";
    default:
      return error.error;
  }
};

/* Definite failures never reached Slack; the rest may have taken effect. */
export const toSlackFailure = (error: SlackWebError): SlackFailure => {
  const fields = {
    reason: reasonOf(error),
    ...("method" in error ? { method: error.method } : {}),
  };
  return definitelyNotDone(error)
    ? new SlackNotDone(fields)
    : new SlackUnconfirmed(fields);
};
