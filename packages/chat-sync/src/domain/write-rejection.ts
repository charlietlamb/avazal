import { type ChatWriteError, Rejected } from "@avazal/chat/domain/errors";
import { Cause, Duration, Effect } from "effect";

export const deliveredButStale =
  (reason: string) =>
  <A, E, R>(followUp: Effect.Effect<A, E, R>): Effect.Effect<A, Rejected, R> =>
    Effect.catchAllCause(followUp, (cause) =>
      Cause.isInterruptedOnly(cause)
        ? Effect.interrupt
        : Effect.logError("chat write follow-up failed", cause).pipe(
            Effect.zipRight(
              Effect.fail(new Rejected({ reason, outcome: "delivered" }))
            )
          )
    );

export const writeRejection = (
  label: string,
  error: ChatWriteError
): Rejected => {
  switch (error._tag) {
    case "Rejected":
      return error;
    case "AuthRevoked":
      return new Rejected({
        reason: `Reconnect ${label} to keep going`,
        reconnect: true,
      });
    case "RateLimited": {
      const retryAfterSeconds = Math.ceil(Duration.toSeconds(error.retryAfter));
      return new Rejected({
        reason: `${label} is busy. Try again in ${retryAfterSeconds}s`,
        retryAfterSeconds,
      });
    }
    case "Transient":
      return new Rejected({ reason: `${label} did not respond` });
    case "ProviderUnavailable":
      return new Rejected({ reason: `${label} is not available` });
    case "ProviderNotVisible":
      return new Rejected({
        reason: `${label} can no longer see this`,
        code: "not_visible",
      });
    case "OutcomeUnknown":
      return new Rejected({
        reason: `${label} did not confirm this. Check before trying again`,
        outcome: "unknown",
      });
    default:
      return error;
  }
};
