import { type Duration, Effect, Either, Schedule } from "effect";
import type { DmFailed, DmSent } from "./slack-dm-sender";

export interface Settlement {
  readonly delivery?: DmSent;
  readonly outcome: "sent" | "not_sent" | "unknown";
  readonly reason?: string;
}

export const notSent = (reason: string): Settlement => ({
  outcome: "not_sent",
  reason,
});

const settlementOf = (result: Either.Either<DmSent, DmFailed>): Settlement =>
  Either.match(result, {
    onRight: (delivery) => ({ outcome: "sent", delivery }),
    onLeft: ({ reason, maybeSent }) =>
      maybeSent ? { outcome: "unknown", reason } : notSent(reason),
  });

export const deliver = <R>(
  send: Effect.Effect<DmSent, DmFailed, R>,
  retries: number,
  backoff: Duration.DurationInput
) =>
  send.pipe(
    Effect.retry({
      schedule: Schedule.exponential(backoff).pipe(
        Schedule.intersect(Schedule.recurs(retries))
      ),
      while: (failure) => failure.retryable && !failure.maybeSent,
    }),
    Effect.either,
    Effect.map(settlementOf)
  );
