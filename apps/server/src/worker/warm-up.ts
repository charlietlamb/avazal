import { Config, Duration } from "effect";

export const workerWarmUp = Config.integer("WORKER_WARM_UP_SECONDS").pipe(
  Config.withDefault(30),
  Config.map(Duration.seconds)
);
