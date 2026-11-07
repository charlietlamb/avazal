import {
  PubSubSigner,
  PubSubSignerLive,
} from "@avazal/testing/aws/pubsub-signer";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect, Runtime } from "effect";

const port = Number(process.argv[2] ?? 4592);

const serve = Effect.gen(function* () {
  const signer = yield* PubSubSigner;
  const run = Runtime.runPromise(yield* Effect.runtime<never>());
  const jwks = yield* Effect.promise(() =>
    fetch(signer.jwksUrl).then((response) => response.text())
  );
  yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        hostname: "127.0.0.1",
        port,
        fetch: async (request) => {
          const url = new URL(request.url);
          if (url.pathname === "/certs") {
            return new Response(jwks, {
              headers: { "content-type": "application/json" },
            });
          }
          const token = await run(
            signer.sign({
              audience: url.searchParams.get("audience") ?? "",
              email: url.searchParams.get("email") ?? "",
            })
          );
          return new Response(token);
        },
      })
    ),
    (server) => Effect.promise(() => server.stop(true))
  );
  yield* Console.log(`push signer http://127.0.0.1:${port}`);
  return yield* Effect.never;
});

BunRuntime.runMain(serve.pipe(Effect.provide(PubSubSignerLive), Effect.scoped));
