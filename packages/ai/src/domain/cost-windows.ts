import { Config, Duration } from "effect";

export interface CostWindows {
  readonly autoDrafts: Duration.Duration;
  readonly model: Duration.Duration;
}

const days = (name: string, fallback: number) =>
  Config.integer(name).pipe(
    Config.withDefault(fallback),
    Config.map((value) => Duration.days(value))
  );

export const CostWindowsConfig: Config.Config<CostWindows> = Config.all({
  model: days("AI_CLASSIFY_WINDOW_DAYS", 7),
  autoDrafts: days("AI_AUTO_DRAFT_WINDOW_DAYS", 1),
});

export const windowStart = (now: number, window: Duration.Duration) =>
  new Date(now - Duration.toMillis(window));
