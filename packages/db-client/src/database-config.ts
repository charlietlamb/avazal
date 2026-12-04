import { Config, Context, Layer, type Redacted } from "effect";

interface DatabaseConfigShape {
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
  })
);
