import { Option, Schema } from "effect";

const RATE_LIMIT_REASONS = new Set([
  "rateLimitExceeded",
  "userRateLimitExceeded",
  "quotaExceeded",
  "RESOURCE_EXHAUSTED",
]);

const ErrorBody = Schema.Struct({
  error: Schema.Struct({
    errors: Schema.optionalWith(
      Schema.Array(Schema.Struct({ reason: Schema.optional(Schema.String) })),
      { default: () => [] }
    ),
  }),
});

const decodeErrorBody = Schema.decodeUnknownOption(Schema.parseJson(ErrorBody));

export const errorReasons = (body: string): readonly string[] =>
  decodeErrorBody(body).pipe(
    Option.map(({ error }) =>
      error.errors.flatMap((entry) => (entry.reason ? [entry.reason] : []))
    ),
    Option.getOrElse(() => [])
  );

export const isRateLimited = (status: number, reasons: readonly string[]) =>
  status === 429 ||
  (status === 403 && reasons.some((reason) => RATE_LIMIT_REASONS.has(reason)));
