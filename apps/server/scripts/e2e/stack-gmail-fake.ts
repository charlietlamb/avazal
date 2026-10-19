import {
  type FakeCompliance,
  type FakePostmasterDay,
  GmailFake,
  type GmailFakeShape,
  makeGmailFake,
} from "@avazal/gmail-fake";
import { Console, Duration, Effect, Layer } from "effect";

type FakeAliases = Parameters<GmailFakeShape["setAliases"]>[0];

type Control = (fake: GmailFakeShape, body: never) => Effect.Effect<void>;

const CONTROLS: Readonly<Record<string, Control | undefined>> = {
  "/aliases": (fake, body: FakeAliases) => fake.setAliases(body),
  "/rate-limit": (fake, body: { seconds: number }) =>
    fake.rateLimit(Duration.seconds(body.seconds)),
  "/signature": (fake, body: { html: string | null }) =>
    fake.setSignature(body.html),
  "/sign-in-as": (fake, body: { email: string | null }) =>
    fake.signInAs(body.email ?? undefined),
  "/consent-as": (fake, body: { email: string }) => fake.consentAs(body.email),
  "/refuse-consent": (fake) => fake.refuseConsent(),
  "/postmaster/publish": (fake, body: { domain: string }) =>
    fake.postmaster.publishTxt(body.domain),
  "/postmaster/stats": (
    fake,
    body: { domain: string; days: readonly FakePostmasterDay[] }
  ) => fake.postmaster.setStats(body.domain, body.days),
  "/postmaster/compliance": (
    fake,
    body: { domain: string; compliance: FakeCompliance }
  ) => fake.postmaster.setCompliance(body.domain, body.compliance),
};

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
          const control = CONTROLS[path];
          if (control && request.method === "POST") {
            await run(control(fake, (await request.json()) as never));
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
