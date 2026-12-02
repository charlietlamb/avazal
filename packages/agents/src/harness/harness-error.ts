import {
  type AgentFailure,
  AgentRejected,
} from "@avazal/schema/agents/runs/errors";
import { Data, Duration, Effect, Option, Schedule } from "effect";

export class HarnessError extends Data.TaggedError("HarnessError")<{
  readonly reason: AgentFailure;
  readonly message: string;
  readonly status?: number;
  readonly providerTag?: string;
  readonly startNotAccepted?: true;
  readonly retryAfter: Option.Option<Duration.Duration>;
}> {}

export const harnessError = (
  reason: AgentFailure,
  message: string,
  retryAfter: Option.Option<Duration.Duration> = Option.none()
) => new HarnessError({ reason, message, retryAfter });

const LONGEST_WAIT = Duration.minutes(2);

const secondsOf = (header: string, now: number) => {
  const seconds = Number(header);
  return Number.isNaN(seconds) ? (Date.parse(header) - now) / 1000 : seconds;
};

const retryAfterOf = (header: string | undefined, now: number) => {
  const seconds = header === undefined ? Number.NaN : secondsOf(header, now);
  return Number.isFinite(seconds) && seconds > 0
    ? Option.some(Duration.seconds(Math.ceil(seconds)))
    : Option.none();
};

const reasonOf = (status: number): AgentFailure => {
  if (status === 401) {
    return "unauthorized";
  }
  if (status === 429) {
    return "rate_limited";
  }
  return status < 500 ? "rejected" : "unavailable";
};

export const statusError = (
  vendor: string,
  status: number,
  headers: Readonly<Record<string, string | undefined>>,
  now: number,
  detail: Option.Option<string> = Option.none(),
  providerTag?: string
) =>
  new HarnessError({
    status,
    providerTag,
    reason: reasonOf(status),
    message:
      reasonOf(status) === "rejected"
        ? Option.getOrElse(detail, () => `${vendor} answered ${status}`)
        : `${vendor} answered ${status}`,
    retryAfter:
      status === 429
        ? retryAfterOf(headers["retry-after"], now)
        : Option.none(),
  });

export const startNotAccepted = (error: HarnessError) =>
  new HarnessError({
    reason: error.reason,
    message: error.message,
    retryAfter: error.retryAfter,
    status: error.status,
    providerTag: error.providerTag,
    startNotAccepted: true,
  });

export const rejected = (error: HarnessError) =>
  new AgentRejected({ reason: error.reason, message: error.message });

export const isRetryable = (error: HarnessError) =>
  error.reason === "unavailable" || error.reason === "rate_limited";

export const vendorWait = Schedule.identity<HarnessError>().pipe(
  Schedule.modifyDelay((error) =>
    Option.match(error.retryAfter, {
      onNone: () => Duration.zero,
      onSome: (wait) => Duration.min(wait, LONGEST_WAIT),
    })
  )
);

export const unlessHidden = <A>(
  effect: Effect.Effect<A, HarnessError>
): Effect.Effect<Option.Option<A>, HarnessError> =>
  effect.pipe(
    Effect.map(Option.some),
    Effect.catchIf(
      (error) => !isRetryable(error),
      () => Effect.succeedNone
    )
  );
