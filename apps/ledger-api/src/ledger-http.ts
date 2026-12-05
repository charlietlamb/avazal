import { HttpApp, HttpServerResponse } from "@effect/platform";
import { Cause, Config, Context, Effect, Layer, Option } from "effect";
import {
  LedgerApiConfig,
  LedgerApiConfigLive,
  withLedgerConfig,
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

const unavailable = (reason: string) =>
  Layer.effect(
    LedgerHttp,
    Effect.map(hostnameOf, (hostname) => ({
      hostname,
      handle: HttpApp.toWebHandler(
        HttpServerResponse.text(reason, { status: 503 })
      ),
    }))
  );

export const LedgerHttpLive = withLedgerConfig(
  Layer.unwrapEffect(
    Effect.map(
      Config.option(Config.redacted("DATABASE_URL")),
      Option.match({
        onNone: () =>
          unavailable("ledger is not configured").pipe(
            Layer.tap(() => Effect.logWarning("ledger is not configured"))
          ),
        onSome: () =>
          Served.pipe(
            Layer.catchAllCause((cause) =>
              unavailable("ledger is unavailable").pipe(
                Layer.tap(() =>
                  Effect.logError("ledger failed to start", Cause.pretty(cause))
                )
              )
            )
          ),
      })
    )
  ).pipe(Layer.provide(LedgerApiConfigLive))
);
