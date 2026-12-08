import { HttpApp, HttpServerResponse } from "@effect/platform";
import { Cause, Config, Context, Effect, Layer, Option } from "effect";
import { serveAgent } from "./agent/agent-listener";
import { LedgerApiConfigLive, withLedgerConfig } from "./config";
import { LedgerApiLive } from "./ledger-api-live";
import { routeLedger } from "./ledger-mount";
import { makeRouter } from "./router";

type Handler = (request: Request) => Promise<Response>;

export interface LedgerHttpShape {
  readonly handle: Handler;
  readonly route: (request: Request) => Promise<Response> | undefined;
}

export class LedgerHttp extends Context.Tag("@avazal/ledger-api/LedgerHttp")<
  LedgerHttp,
  LedgerHttpShape
>() {}

const mounted = (handle: Handler): LedgerHttpShape => ({
  handle,
  route: routeLedger(handle),
});

const Served = Layer.scoped(
  LedgerHttp,
  Effect.gen(function* () {
    const router = yield* makeRouter;
    const runtime = yield* Effect.runtime<never>();
    const handle = HttpApp.toWebHandlerRuntime(runtime)(router);
    yield* serveAgent(handle);
    return mounted(handle);
  })
).pipe(Layer.provide(LedgerApiLive));

const unavailable = (reason: string) =>
  Layer.succeed(
    LedgerHttp,
    mounted(
      HttpApp.toWebHandler(HttpServerResponse.text(reason, { status: 503 }))
    )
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
