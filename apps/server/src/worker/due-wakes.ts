import { makeWake, runWhenDue, type Wake } from "@avazal/db-client/wake";
import { Context, Duration, Effect, Layer, Option } from "effect";
import { keepRunning } from "./keep-running";

export class GithubWake extends Context.Tag("GithubWake")<GithubWake, Wake>() {}
export class CompletionWake extends Context.Tag("CompletionWake")<
  CompletionWake,
  Wake
>() {}

export const DueWakesLive = Layer.mergeAll(
  Layer.effect(GithubWake, makeWake),
  Layer.effect(CompletionWake, makeWake)
);

const OVERDUE_BACKOFF_CAP = Duration.minutes(30);

export const delayUntilDue = (
  now: Date,
  floor: Duration.DurationInput,
  dueTimes: ReadonlyArray<Date | null | undefined>
) => {
  const earliest = Math.min(
    ...dueTimes.flatMap((due) => (due ? [due.getTime()] : []))
  );
  if (!Number.isFinite(earliest)) {
    return Option.none();
  }
  const until = earliest - now.getTime();
  const wait =
    until >= 0
      ? until
      : Math.min(-until, Duration.toMillis(OVERDUE_BACKOFF_CAP));
  return Option.some(Duration.max(Duration.millis(wait), floor));
};

export const recoverWhenDue = <E, R>(
  wake: Wake,
  message: string,
  retryAfter: Duration.DurationInput,
  pass: Effect.Effect<Option.Option<Duration.DurationInput>, E, R>
) =>
  runWhenDue(
    wake,
    pass.pipe(
      keepRunning(message),
      Effect.map((next) => next ?? Option.some(retryAfter))
    )
  );
