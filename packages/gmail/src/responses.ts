import { RateLimited, Transient } from "@avazal/google-sync/errors";
import { Rejected } from "@avazal/mail/errors";
import { Clock, Duration, Effect, Option, Schema } from "effect";
import { ErrorBody } from "./wire";

class NotFound extends Schema.TaggedError<NotFound>()("NotFound", {}) {}

const RETRY_AFTER = /Retry after (\S+)/;
const RATE_LIMIT_REASONS = new Set([
  "rateLimitExceeded",
  "userRateLimitExceeded",
  "RESOURCE_EXHAUSTED",
]);
const DEFAULT_RETRY = Duration.minutes(1);

const decodeError = Schema.decodeUnknownOption(Schema.parseJson(ErrorBody));

const retryAfter = (body: string, header: string | undefined) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const stamp = decodeError(body).pipe(
      Option.flatMapNullable(
        ({ error }) => error.message.match(RETRY_AFTER)?.[1]
      ),
      Option.map((iso) => Date.parse(iso)),
      Option.filter((at) => !Number.isNaN(at))
    );
    if (Option.isSome(stamp)) {
      return Duration.millis(Math.max(0, stamp.value - now));
    }
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Duration.seconds(seconds);
    }
    const at = header === undefined ? Number.NaN : Date.parse(header);
    return Number.isNaN(at)
      ? DEFAULT_RETRY
      : Duration.millis(Math.max(0, at - now));
  });

const isRateLimit = (status: number, body: string) =>
  status === 429 ||
  (status === 403 &&
    decodeError(body).pipe(
      Option.exists(({ error }) =>
        error.errors.some((entry) => RATE_LIMIT_REASONS.has(entry.reason ?? ""))
      )
    ));

const NOT_REJECTIONS = new Set([401, 404, 408, 429]);

const isRejection = (status: number, body: string) =>
  status >= 400 &&
  status < 500 &&
  !NOT_REJECTIONS.has(status) &&
  !isRateLimit(status, body);

export const modifyFailureFor = (
  status: number,
  body: string,
  retryAfterHeader: string | undefined
) =>
  isRejection(status, body)
    ? Effect.fail(new Rejected({ reason: `gmail ${status}` }))
    : failureFor(status, body, retryAfterHeader);

export const failureFor = (
  status: number,
  body: string,
  retryAfterHeader: string | undefined
) =>
  Effect.gen(function* () {
    if (status === 404) {
      return yield* new NotFound();
    }
    if (isRateLimit(status, body)) {
      return yield* new RateLimited({
        retryAfter: yield* retryAfter(body, retryAfterHeader),
      });
    }
    return yield* new Transient({ reason: `gmail ${status}` });
  });
