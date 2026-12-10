import { Clock, Duration, Effect, FiberRef, HashMap } from "effect";

const SLOW_MILLIS = Duration.toMillis(Duration.seconds(1));

type Stage = "ingest queue" | "resolve conversations" | "lookup Slack presence";

const logSlow = (stage: Stage, millis: number) =>
  millis > SLOW_MILLIS
    ? Effect.logWarning("chat stage slow").pipe(
        Effect.annotateLogs({ stage, millis: Math.round(millis) }),
        Effect.locally(FiberRef.currentLogAnnotations, HashMap.empty())
      )
    : Effect.void;

export const timeChatStage =
  (stage: Exclude<Stage, "ingest queue">) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.timed,
      Effect.tap(([elapsed]) => logSlow(stage, Duration.toMillis(elapsed))),
      Effect.map(([, value]) => value)
    );

export const logIngestQueueAge = (queuedAt: number | undefined) =>
  queuedAt === undefined
    ? Effect.void
    : Clock.currentTimeMillis.pipe(
        Effect.flatMap((now) => logSlow("ingest queue", now - queuedAt))
      );
