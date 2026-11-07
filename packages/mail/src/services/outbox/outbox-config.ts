import { Config, Context, Duration, Layer } from "effect";

export interface OutboxConfigShape {
  readonly lease: Duration.Duration;
  readonly maxAttempts: number;
  readonly recheckAfter: Duration.Duration;
  readonly retryBase: Duration.Duration;
  readonly settleGrace: Duration.Duration;
  readonly sweepLimit: number;
  readonly undo: Duration.Duration;
}

export class OutboxConfig extends Context.Tag("@avazal/mail/OutboxConfig")<
  OutboxConfig,
  OutboxConfigShape
>() {}

export const OutboxConfigLive = Layer.effect(
  OutboxConfig,
  Config.all({
    undo: Config.integer("MAIL_UNDO_SECONDS").pipe(
      Config.withDefault(5),
      Config.map(Duration.seconds)
    ),
    retryBase: Config.duration("MAIL_SEND_RETRY_BASE").pipe(
      Config.withDefault(Duration.seconds(30))
    ),
    lease: Config.succeed(Duration.minutes(2)),
    settleGrace: Config.succeed(Duration.minutes(1)),
    maxAttempts: Config.succeed(8),
    recheckAfter: Config.succeed(Duration.minutes(1)),
    sweepLimit: Config.succeed(500),
  })
);
