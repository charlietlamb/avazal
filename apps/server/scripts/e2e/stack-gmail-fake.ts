import {
  GmailFake,
  type GmailFakeShape,
  makeGmailFake,
} from "@avazal/gmail-fake";
import { Console, Duration, Effect, Layer } from "effect";

type FakeAliases = Parameters<GmailFakeShape["setAliases"]>[0];

const OWNER = process.env.E2E_GMAIL_OWNER ?? "olive@northwind.example";
const FAKE_PORT = Number(process.argv[2] ?? 3077);
const CONTROL_PORT = Number(process.argv[3] ?? 3078);

const program = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const runtime = yield* Effect.runtime<GmailFake>();
  const run = <A>(effect: Effect.Effect<A, never, GmailFake>) =>
    Effect.runPromise(effect.pipe(Effect.provide(runtime.context)));
  yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        hostname: "127.0.0.1",
        port: CONTROL_PORT,
        fetch: async (request) => {
          const path = new URL(request.url).pathname;
          if (path === "/healthz") {
            return new Response("ok");
          }
          if (path === "/sent") {
            return Response.json(await run(fake.sent()));
          }
          if (path === "/aliases" && request.method === "POST") {
            const aliases = (await request.json()) as FakeAliases;
            await run(fake.setAliases(aliases));
            return new Response(null, { status: 204 });
          }
          if (path === "/rate-limit" && request.method === "POST") {
            const { seconds } = (await request.json()) as { seconds: number };
            await run(fake.rateLimit(Duration.seconds(seconds)));
            return new Response(null, { status: 204 });
          }
          if (path === "/signature" && request.method === "POST") {
            const { html } = (await request.json()) as { html: string | null };
            await run(fake.setSignature(html));
            return new Response(null, { status: 204 });
          }
          return new Response("not found", { status: 404 });
        },
      })
    ),
    (server) => Effect.promise(() => server.stop(true))
  );
  yield* Console.log(`fake gmail ${fake.baseUrl} control=${CONTROL_PORT}`);
  return yield* Effect.never;
});

Effect.runPromise(
  program.pipe(
    Effect.provide(Layer.scoped(GmailFake, makeGmailFake(OWNER, FAKE_PORT))),
    Effect.scoped
  )
);
