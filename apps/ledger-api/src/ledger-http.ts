import { HttpApp, HttpServerResponse } from "@effect/platform";
import { Config, ConfigProvider, Context, Effect, Layer, Option } from "effect";
import {
  LedgerApiConfig,
  LedgerApiConfigLive,
  ledgerConfigProvider,
} from "./config";
import { LedgerApiLive } from "./ledger-api-live";
import { makeRouter } from "./router";

export interface LedgerHttpShape {
  readonly handle: (request: Request) => Promise<Response>;
  readonly hostname: string;
}

export class LedgerHttp extends Context.Tag("@avazal/ledger-api/LedgerHttp")<
  LedgerHttp,
  LedgerHttpShape
>() {}

const hostnameOf = Effect.map(
  LedgerApiConfig,
  ({ apiOrigin }) => new URL(apiOrigin).hostname
);

const Served = Layer.scoped(
  LedgerHttp,
  Effect.gen(function* () {
    const router = yield* makeRouter;
    const runtime = yield* Effect.runtime<never>();
    return {
      hostname: yield* hostnameOf,
      handle: HttpApp.toWebHandlerRuntime(runtime)(router),
    };
  })
).pipe(Layer.provide(LedgerApiLive));

const Unconfigured = Layer.effect(
  LedgerHttp,
  Effect.map(hostnameOf, (hostname) => ({
    hostname,
    handle: HttpApp.toWebHandler(
      HttpServerResponse.text("ledger is not configured", { status: 503 })
    ),
  }))
).pipe(Layer.tap(() => Effect.logWarning("ledger is not configured")));

export const LedgerHttpLive = Layer.unwrapEffect(
  Effect.map(
    Config.option(Config.redacted("DATABASE_URL")),
    Option.match({ onNone: () => Unconfigured, onSome: () => Served })
  )
).pipe(
  Layer.provide(LedgerApiConfigLive),
  Layer.provide(
    Layer.setConfigProvider(ledgerConfigProvider(ConfigProvider.fromEnv()))
  )
);
