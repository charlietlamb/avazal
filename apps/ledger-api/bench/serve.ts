import { HttpApp } from "@effect/platform";
import { Effect } from "effect";
import { makeRouter } from "../src/router";

export const serveLedger = Effect.gen(function* () {
  const handler = HttpApp.toWebHandlerRuntime(yield* Effect.runtime<never>())(
    yield* makeRouter
  );
  const server = yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        idleTimeout: 30,
        fetch: (request) => handler(request),
      })
    ),
    (served) => Effect.promise(() => served.stop(true))
  );
  return `http://127.0.0.1:${server.port}`;
});
