import { Clock, Config, Console, Effect, Record } from "effect";

const emfOn = Config.string("NODE_ENV").pipe(
  Config.map((env) => env === "production"),
  Config.withDefault(false)
);

export const emitMetrics = (
  namespace: string,
  dimensions: Record<string, string>,
  values: Record<string, number>
) =>
  Effect.gen(function* () {
    if (!(yield* Effect.orElseSucceed(emfOn, () => false))) {
      return;
    }
    const keys = Record.keys(dimensions);
    yield* Console.log(
      JSON.stringify({
        _aws: {
          Timestamp: yield* Clock.currentTimeMillis,
          CloudWatchMetrics: [
            {
              Namespace: namespace,
              Dimensions: keys
                .map((_, end) => keys.slice(0, end))
                .concat([keys]),
              Metrics: Record.keys(values).map((name) => ({ Name: name })),
            },
          ],
        },
        ...dimensions,
        ...values,
      })
    );
  });
