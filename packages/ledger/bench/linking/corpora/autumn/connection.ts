import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfig } from "@avazal/db/config";
import { Config, Effect, Layer, Redacted } from "effect";

export const readOnlyUrl = (url: string) => {
  const parsed = new URL(url);
  parsed.searchParams.set("options", "-c default_transaction_read_only=on");
  return parsed.toString();
};

export const ReadOnlyDatabase = DatabaseLive.pipe(
  Layer.provide(
    Layer.effect(
      DatabaseConfig,
      Effect.map(Config.redacted("DATABASE_URL"), (url) => ({
        url: Redacted.make(readOnlyUrl(Redacted.value(url))),
        poolMax: 1,
      }))
    )
  )
);
