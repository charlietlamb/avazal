import { Config, Context, Layer, Option, type Redacted } from "effect";

interface DatabaseConfigShape {
  readonly applicationName?: string;
  readonly poolMax?: number;
  readonly url: Redacted.Redacted<string>;
}

export class DatabaseConfig extends Context.Tag(
  "@avazal/db-client/DatabaseConfig"
)<DatabaseConfig, DatabaseConfigShape>() {}

export const DatabaseConfigLive = Layer.effect(
  DatabaseConfig,
  Config.all({
    url: Config.redacted("DATABASE_URL"),
    poolMax: Config.integer("DATABASE_POOL_MAX").pipe(Config.withDefault(30)),
    applicationName: Config.option(Config.string("BUILD_REVISION")).pipe(
      Config.map(Option.getOrUndefined)
    ),
  })
);
