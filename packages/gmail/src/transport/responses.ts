import {
  decodeErrorBody,
  errorReasons,
  isInsufficientScope,
  isRateLimited,
} from "@avazal/google-sync/domain/google-failure";
import { Rejected } from "@avazal/mail/domain/errors";
import {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { retryAfter as retryAfterHeader } from "@avazal/schema/providers/retry";
import { Clock, Duration, Effect, Option, Schema } from "effect";

class NotFound extends Schema.TaggedError<NotFound>()("NotFound", {}) {}

const RETRY_AFTER = /Retry after (\S+)/;
const DEFAULT_RETRY = Duration.minutes(1);

const retryAfter = (body: string, header: string | undefined) =>
  Effect.gen(function* () {
    const stamp = decodeErrorBody(body).pipe(
      Option.flatMapNullable(
        ({ error }) => error.message?.match(RETRY_AFTER)?.[1]
      ),
      Option.map((iso) => Date.parse(iso)),
      Option.filter((at) => !Number.isNaN(at))
    );
    if (Option.isNone(stamp)) {
      return yield* retryAfterHeader(header, DEFAULT_RETRY);
    }
    const now = yield* Clock.currentTimeMillis;
    return Duration.millis(Math.max(0, stamp.value - now));
  });

const isRateLimit = (status: number, body: string) =>
  isRateLimited(status, errorReasons(body));

const NOT_REJECTIONS = new Set([401, 404, 408, 429]);

const isRejection = (status: number, body: string) =>
  status >= 400 &&
  status < 500 &&
  !NOT_REJECTIONS.has(status) &&
  !isRateLimit(status, body) &&
  !isInsufficientScope(status, body);

export const modifyFailureFor = (
  status: number,
  body: string,
  retryAfterHeader: string | undefined
): Effect.Effect<
  never,
  Rejected | AuthRevoked | NotFound | RateLimited | Transient
> =>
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
      yield* Effect.logWarning("gmail rate limited").pipe(
        Effect.annotateLogs({
          status,
          reasons: errorReasons(body).join(" | ") || "unknown",
        })
      );
      return yield* new RateLimited({
        retryAfter: yield* retryAfter(body, retryAfterHeader),
      });
    }
    if (isInsufficientScope(status, body)) {
      return yield* new AuthRevoked();
    }
    return yield* new Transient({ reason: `gmail ${status}` });
  });
