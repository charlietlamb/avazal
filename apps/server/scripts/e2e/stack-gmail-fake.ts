import {
  type FakeCalendar,
  type FakeEventInput,
  type FakeEventTime,
  GmailFake,
  type GmailFakeShape,
  makeGmailFake,
} from "@avazal/fakes/gmail/gmail-fake";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Duration, Effect, Layer } from "effect";
import {
  type ControlHandler,
  type ControlRoutes,
  routeTable,
  serveControl,
} from "./control-server";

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

interface AnthropicRequest {
  readonly tool_choice?: { readonly name?: string };
}

const FALLBACK_DRAFT =
  "Thanks for the note. I'll take a look and come back to you today.\n\nCharlie";

const scriptedDrafts = new Map<string, string>();

const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

const anthropicDraft = (request: AnthropicRequest) => {
  const prompt = JSON.stringify(request);
  const searchable = letters(prompt);
  const scripted = [...scriptedDrafts].find(([match]) =>
    searchable.includes(letters(match))
  );
  const { tool_choice } = request;
  return {
    id: `msg_fake_${scriptedDrafts.size}`,
    type: "message",
    role: "assistant",
    model: "e2e-fake-claude",
    content: [
      {
        type: "tool_use",
        id: "toolu_fake",
        name: tool_choice?.name ?? "draft",
        input: { body: scripted?.[1] ?? FALLBACK_DRAFT, gaps: [] },
      },
    ],
    stop_reason: "tool_use",
    stop_sequence: null,
    usage: { input_tokens: Math.ceil(prompt.length / 4), output_tokens: 60 },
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
};

const OWNER = process.env.E2E_GMAIL_OWNER ?? "olive@northwind.example";
const FAKE_PORT = Number(process.argv[2] ?? 3077);
const CONTROL_PORT = Number(process.argv[3] ?? 3078);

const READS: ControlRoutes<GmailFake, { readonly fake: GmailFakeShape }> = {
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
  "POST /anthropic/v1/messages": async ({ request }) =>
    anthropicDraft((await request.json()) as AnthropicRequest),
  "POST /anthropic/demo/draft": async ({ request }) => {
    const { match, body } = (await request.json()) as {
      readonly body: string;
      readonly match: string;
    };
    scriptedDrafts.set(match, body);
    return "ok";
  },
};

const controls =
  (fake: GmailFakeShape): ControlHandler<GmailFake> =>
  async (request, run) => {
    const control = CONTROLS[new URL(request.url).pathname];
    if (control === undefined || request.method !== "POST") {
      return new Response("not found", { status: 404 });
    }
    await run(control(fake, (await request.json()) as never));
    return new Response(null, { status: 204 });
  };

const program = Effect.gen(function* () {
  const fake = yield* GmailFake;
  yield* serveControl(
    CONTROL_PORT,
    routeTable(READS, { fake }, controls(fake))
  );
  yield* Console.log(`fake gmail ${fake.baseUrl} control=${CONTROL_PORT}`);
  return yield* Effect.never;
});

BunRuntime.runMain(
  program.pipe(
    Effect.provide(Layer.scoped(GmailFake, makeGmailFake(OWNER, FAKE_PORT))),
    Effect.scoped
  )
);
