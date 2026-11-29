import { FastCheck, Option, Schema } from "effect";

const DEFAULT_RUNS = 100;

const Runs = Schema.NumberFromString.pipe(Schema.int(), Schema.positive());
const Seed = Schema.NumberFromString.pipe(Schema.int());

const fromEnv = <A>(name: string, schema: Schema.Schema<A, string>) =>
  Option.fromNullable(process.env[name]).pipe(
    Option.filter((raw) => raw.length > 0),
    Option.map(Schema.decodeSync(schema))
  );

export const fcRuns = (fallback = DEFAULT_RUNS) =>
  Option.getOrElse(fromEnv("FC_RUNS", Runs), () => fallback);

type Overrides<Ts> = Omit<FastCheck.Parameters<Ts>, "numRuns" | "seed">;

const parameters = <Ts>(
  fallbackRuns: number,
  overrides: Overrides<Ts>
): FastCheck.Parameters<Ts> => {
  const seed = fromEnv("FC_SEED", Seed);
  const path = Option.fromNullable(process.env.FC_PATH);
  return {
    ...overrides,
    numRuns: fcRuns(fallbackRuns),
    ...Option.match(seed, {
      onNone: () => ({}),
      onSome: (value) => ({
        seed: value,
        ...Option.match(path, {
          onNone: () => ({}),
          onSome: (replay) => ({ path: replay }),
        }),
      }),
    }),
  };
};

export interface PropertyOptions<Ts> extends Overrides<Ts> {
  readonly runs?: number;
}

export const assertProperty = <Ts>(
  property: FastCheck.IProperty<Ts>,
  { runs = DEFAULT_RUNS, ...overrides }: PropertyOptions<Ts> = {}
) => FastCheck.assert(property, parameters(runs, overrides));

export const assertAsyncProperty = <Ts>(
  property: FastCheck.IAsyncProperty<Ts>,
  { runs = DEFAULT_RUNS, ...overrides }: PropertyOptions<Ts> = {}
) => FastCheck.assert(property, parameters(runs, overrides));

export const propertyTimeout = (
  perRunMs: number,
  fallbackRuns = DEFAULT_RUNS
) => Math.max(5000, perRunMs * fcRuns(fallbackRuns));
