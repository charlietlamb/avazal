import { Config, Context, Layer, Redacted } from "effect";

export interface DatabaseConfigShape {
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
  })
);

const POOLER_HOST = /-pooler\./;

export const listenUrl = (url: Redacted.Redacted<string>) =>
  Redacted.make(Redacted.value(url).replace(POOLER_HOST, "."));
