import { Config, Context, Layer, Redacted } from "effect";

interface DatabaseConfigShape {
  readonly poolMax?: number;
  readonly url: Redacted.Redacted<string>;
}

export class DatabaseConfig extends Context.Tag("@avazal/db/DatabaseConfig")<
  DatabaseConfig,
  DatabaseConfigShape
>() {}

export const DatabaseConfigLive = Layer.effect(
  DatabaseConfig,
  Config.all({
    url: Config.redacted("DATABASE_URL"),
    poolMax: Config.integer("DATABASE_POOL_MAX").pipe(Config.withDefault(30)),
  })
);

export const connectionOptions = {
  connectionTimeoutMillis: 5000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
} as const;

const POOLER_HOST = /-pooler\./;

export const listenUrl = (url: Redacted.Redacted<string>) =>
  Redacted.make(Redacted.value(url).replace(POOLER_HOST, "."));
