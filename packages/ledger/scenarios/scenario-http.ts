import { FetchHttpClient, HttpApiClient } from "@effect/platform";
import { Config, Effect } from "effect";
import { LedgerApi } from "../src/api";

export const makeScenarioHttp = Effect.gen(function* () {
  const port = yield* Config.integer("LEDGER_PORT").pipe(
    Config.withDefault(3107)
  );
  const baseUrl = `http://127.0.0.1:${port}`;
  const { operations } = yield* HttpApiClient.make(LedgerApi, {
    baseUrl,
  }).pipe(Effect.provide(FetchHttpClient.layer));
  return { operations, baseUrl };
});

export type ScenarioHttp = Effect.Effect.Success<typeof makeScenarioHttp>;
