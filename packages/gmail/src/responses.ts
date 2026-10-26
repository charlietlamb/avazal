import { RateLimited, Transient } from "@avazal/google-sync/errors";
import { retryAfter as retryAfterHeader } from "@avazal/google-sync/google-api";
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
    const stamp = decodeError(body).pipe(
      Option.flatMapNullable(
        ({ error }) => error.message.match(RETRY_AFTER)?.[1]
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
  status === 429 ||
  (status === 403 &&
    decodeError(body).pipe(
      Option.exists(({ error }) =>
        error.errors.some((entry) => RATE_LIMIT_REASONS.has(entry.reason ?? ""))
      )
    ));

const errorReasons = (body: string): string =>
  decodeError(body).pipe(
    Option.map(({ error }) =>
      error.errors.flatMap((entry) => (entry.reason ? [entry.reason] : []))
    ),
    Option.filter((reasons) => reasons.length > 0),
    Option.match({
      onNone: () => "unknown",
      onSome: (reasons) => reasons.join(" | "),
    })
  );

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
      yield* Effect.logWarning("gmail rate limited").pipe(
        Effect.annotateLogs({
          status,
          reasons: errorReasons(body),
        })
      );
      return yield* new RateLimited({
        retryAfter: yield* retryAfter(body, retryAfterHeader),
      });
    }
    return yield* new Transient({ reason: `gmail ${status}` });
  });
