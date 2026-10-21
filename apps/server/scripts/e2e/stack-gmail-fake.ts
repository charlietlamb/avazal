import {
  type FakeCalendar,
  type FakeCompliance,
  type FakeEventInput,
  type FakeEventTime,
  type FakePostmasterDay,
  GmailFake,
  type GmailFakeShape,
  makeGmailFake,
} from "@avazal/gmail-fake";
import { Console, Duration, Effect, Layer } from "effect";

type FakeAliases = Parameters<GmailFakeShape["setAliases"]>[0];
type FakeMessageInput = Parameters<GmailFakeShape["deliver"]>[0];

interface JevRequest {
  readonly questions: Readonly<Record<string, unknown>>;
  readonly state: { readonly email?: { readonly subject?: string } };
}

const ASKS = /\?/;

const jevProbability = (key: string, asks: boolean) => {
  if (key === "needs_reply") {
    return asks ? 0.92 : 0.08;
  }
  return key === "from_person" ? 0.95 : 0.04;
};

const jevAnswer = ({ questions, state }: JevRequest) => {
  const asks = ASKS.test(JSON.stringify(state));
  return {
    model: "e2e-fake-jev",
    answers: Object.fromEntries(
      Object.keys(questions).map((key) => [
        key,
        { type: "noul", noul: jevProbability(key, asks) },
      ])
    ),
    usage: { input_tokens: 1, output_tokens: 0 },
  };
};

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
  "/deny-scopes": (fake, body: { scopes: readonly string[] }) =>
    fake.denyScopes(body.scopes),
  "/revoke-token": (fake) => fake.revokeToken(),
  "/fail-next": (fake, body: { path: string; status: number }) =>
    fake.failNext(body.path, body.status),
  "/calendar/calendar": (fake, body: FakeCalendar) =>
    fake.calendar.addCalendar(body),
  "/calendar/move": (
    fake,
    body: {
      calendarId: string;
      eventId: string;
      start: FakeEventTime;
      end: FakeEventTime;
    }
  ) =>
    Effect.asVoid(
      fake.calendar.moveEvent(body.calendarId, body.eventId, {
        start: body.start,
        end: body.end,
      })
    ),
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

interface ReadInput {
  readonly fake: GmailFakeShape;
  readonly request: Request;
  readonly run: <A>(effect: Effect.Effect<A, never, GmailFake>) => Promise<A>;
  readonly url: URL;
}

const READS: Readonly<
  Record<string, ((input: ReadInput) => Promise<unknown>) | undefined>
> = {
  "GET /healthz": async () => "ok",
  "GET /sent": ({ fake, run }) => run(fake.sent()),
  "POST /deliver": async ({ fake, request, run }) =>
    run(fake.deliver((await request.json()) as FakeMessageInput)),
  "GET /labels": async ({ fake, url, run }) =>
    (await run(fake.labelsOf(url.searchParams.get("id") ?? ""))) ?? null,
  "POST /calendar/event": async ({ fake, request, run }) => {
    const { calendarId, ...input } =
      (await request.json()) as FakeEventInput & {
        calendarId: string;
      };
    return run(fake.calendar.addEvent(calendarId, input));
  },
  "POST /jev/v1/systemone": async ({ request }) =>
    jevAnswer((await request.json()) as JevRequest),
};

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
          const url = new URL(request.url);
          const reply = READS[`${request.method} ${url.pathname}`];
          if (reply) {
            return Response.json(await reply({ fake, request, url, run }));
          }
          const path = url.pathname;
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
