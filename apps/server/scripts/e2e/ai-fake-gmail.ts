import {
  GmailFake,
  type GmailFakeShape,
  makeGmailFake,
} from "@avazal/gmail-fake";
import { Clock, Console, Effect, Layer } from "effect";

type FakeMessageInput = Parameters<GmailFakeShape["deliver"]>[0];

const OWNER = "sam@northwind.example";
const CONTROL_PORT = Number(process.argv[2] ?? 4592);
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const SIGNATURE_HTML =
  "<div>Sam Rivera<br>Founder, Northwind<br>northwind.example</div>";

const pastReplies = [
  {
    to: "Maya Chen <maya@harborlight.example>",
    subject: "Q3 update",
    inbound: "Hi Sam, could you share the Q3 numbers before our call?",
    reply:
      "hey maya, attached the q3 summary. revenue up 18%, burn flat. happy to walk through it thursday.\n\ns",
  },
  {
    to: "Maya Chen <maya@harborlight.example>",
    subject: "Intro to Priya",
    inbound: "Would an intro to Priya at Lumen Health be useful?",
    reply:
      "hey maya, yes please, that would be great. they're exactly the kind of team we want to talk to.\n\ns",
  },
  {
    to: "Maya Chen <maya@harborlight.example>",
    subject: "Board deck",
    inbound: "Can you send the board deck a day early this time?",
    reply: "hey maya, will do. you'll have it wednesday night.\n\ns",
  },
  {
    to: "Daniel Ortiz <daniel@kettlebrook.example>",
    subject: "Pilot kickoff",
    inbound: "Ready to kick off the pilot next week?",
    reply:
      "hey daniel, yes, ready on our side. i'll send the onboarding checklist tomorrow.\n\ns",
  },
  {
    to: "Leo Park <leo@northwind.example>",
    subject: "Hiring plan",
    inbound: "Thoughts on the hiring plan doc?",
    reply:
      "hey leo, looks good. let's push the second backend role to january.\n\ns",
  },
];

const updates: readonly FakeMessageInput[] = [
  {
    from: "Stripe <notifications@stripe.com>",
    subject: "Your payout of $18,420.00 is on the way",
    text: "A payout of $18,420.00 is on its way to your bank account ending 4242.",
    headers: {
      "Auto-Submitted": "auto-generated",
      "Feedback-ID": "payouts:stripe",
    },
    labelIds: ["INBOX", "CATEGORY_UPDATES"],
  },
  {
    from: "Lenny's Newsletter <lenny@substack.example>",
    subject: "How the best teams run pricing",
    text: "This week: three pricing teams share what worked.",
    headers: {
      "List-Unsubscribe": "<https://substack.example/unsubscribe>",
      "List-Id": "lenny.substack.example",
    },
    labelIds: ["INBOX", "CATEGORY_PROMOTIONS"],
  },
];

const seed = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const now = yield* Clock.currentTimeMillis;
  for (const [index, past] of pastReplies.entries()) {
    const at = now - (index + 3) * DAY_MS;
    const inbound = yield* fake.deliver({
      from: past.to,
      to: OWNER,
      subject: past.subject,
      text: past.inbound,
      internalDate: at,
      labelIds: ["INBOX"],
    });
    yield* fake.deliver({
      from: `Sam Rivera <${OWNER}>`,
      to: past.to,
      subject: `Re: ${past.subject}`,
      text: past.reply,
      internalDate: at + HOUR_MS,
      threadId: inbound.threadId,
      labelIds: ["SENT"],
    });
  }
  for (const [index, update] of updates.entries()) {
    yield* fake.deliver({
      ...update,
      to: OWNER,
      internalDate: now - (index + 1) * HOUR_MS,
    });
  }
  yield* fake.setSignature(SIGNATURE_HTML);
});

const program = Effect.gen(function* () {
  const fake = yield* GmailFake;
  yield* seed;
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
          if (path === "/sent") {
            return Response.json(await run(fake.sent()));
          }
          const input = (await request.json()) as FakeMessageInput;
          const message = await run(fake.deliver({ to: OWNER, ...input }));
          return Response.json(message);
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
    Effect.provide(Layer.scoped(GmailFake, makeGmailFake(OWNER))),
    Effect.scoped
  )
);
