import {
  errorReasons,
  isRateLimited,
} from "@avazal/google-sync/domain/google-failure";
import {
  decodeGoogleJson,
  logGoogleFailure,
} from "@avazal/google-sync/services/google-api";
import { RateLimited, Transient } from "@avazal/schema/providers/errors";
import { retryAfter } from "@avazal/schema/providers/retry";
import type { HttpClientResponse } from "@effect/platform";
import { Duration, Effect, type Schema } from "effect";

const DEFAULT_RETRY_AFTER = Duration.seconds(30);
const UNREADABLE = "calendar response unreadable";

export const readCalendarResponse = <A, I>(
  schema: Schema.Schema<A, I>,
  response: HttpClientResponse.HttpClientResponse
) =>
  Effect.gen(function* () {
    if (response.status === 429 || response.status === 403) {
      const reasons = errorReasons(
        yield* Effect.orElseSucceed(response.text, () => "")
      );
      if (!isRateLimited(response.status, reasons)) {
        return yield* new Transient({
          reason: `calendar responded ${response.status} ${reasons.join(" | ") || "forbidden"}`,
        });
      }
      return yield* new RateLimited({
        retryAfter: yield* retryAfter(
          response.headers["retry-after"],
          DEFAULT_RETRY_AFTER
        ),
      });
    }
    if (response.status >= 300) {
      return yield* new Transient({
        reason: `calendar responded ${response.status}`,
      });
    }
    const body = yield* response.text.pipe(
      Effect.tapError(logGoogleFailure(UNREADABLE)),
      Effect.mapError(() => new Transient({ reason: UNREADABLE }))
    );
    return yield* decodeGoogleJson(schema, body, UNREADABLE);
  });
