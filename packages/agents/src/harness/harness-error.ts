import type { AgentFailure } from "@avazal/schema/agents/runs/errors";
import { Data, Duration, Effect, Option } from "effect";

export class HarnessError extends Data.TaggedError("HarnessError")<{
  readonly reason: AgentFailure;
  readonly message: string;
  readonly retryAfter: Option.Option<Duration.Duration>;
}> {}

export const harnessError = (
  reason: AgentFailure,
  message: string,
  retryAfter: Option.Option<Duration.Duration> = Option.none()
) => new HarnessError({ reason, message, retryAfter });

const retryAfterOf = (header: string | undefined) => {
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0
    ? Option.some(Duration.seconds(Math.ceil(seconds)))
    : Option.none();
};

const reasonOf = (status: number): AgentFailure => {
  if (status === 401 || status === 403) {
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
  headers: Readonly<Record<string, string | undefined>>
) =>
  harnessError(
    reasonOf(status),
    `${vendor} answered ${status}`,
    status === 429 ? retryAfterOf(headers["retry-after"]) : Option.none()
  );

export const isRetryable = (error: HarnessError) =>
  error.reason === "unavailable" || error.reason === "rate_limited";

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
