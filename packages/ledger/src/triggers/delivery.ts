import { type Duration, Effect, Either, Schedule } from "effect";
import type { SendFailed, Sent } from "./slack-sender";

export interface Settlement {
  readonly delivery?: Sent;
  readonly outcome: "sent" | "not_sent" | "unknown" | "held";
  readonly reason?: string;
  readonly retryable?: boolean;
}

export const notSent = (reason: string, retryable = false): Settlement => ({
  outcome: "not_sent",
  reason,
  retryable,
});

const HELD = "agent_held";
const MAX_HELD_REASON = 300;

export const held = (why: string): Settlement => ({
  outcome: "held",
  reason: why.trim().slice(0, MAX_HELD_REASON) || HELD,
});

const settlementOf = (result: Either.Either<Sent, SendFailed>): Settlement =>
  Either.match(result, {
    onRight: (delivery) => ({ outcome: "sent", delivery }),
    onLeft: ({ reason, maybeSent, retryable }) =>
      maybeSent ? { outcome: "unknown", reason } : notSent(reason, retryable),
  });

export const deliver = <R>(
  send: Effect.Effect<Sent, SendFailed, R>,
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
