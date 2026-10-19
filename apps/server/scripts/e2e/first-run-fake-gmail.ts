import {
  GmailFake,
  type GmailFakeShape,
  makeGmailFake,
} from "@avazal/gmail-fake";
import { Clock, Console, Effect, Layer } from "effect";

type FakeMessageInput = Parameters<GmailFakeShape["deliver"]>[0];

const OWNER = "charlie@northwind.example";
const TOTAL = Number(process.argv[2] ?? 300);
const CONTROL_PORT = Number(process.argv[3] ?? 4593);
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const SPREAD_DAYS = 29;

const people = [
  "Maya Chen <maya@harborlight.example>",
  "Daniel Ortiz <daniel@kettlebrook.example>",
  "Priya Raman <priya@lumenhealth.example>",
  "Leo Park <leo@northwind.example>",
  "Sofia Alvarez <sofia@brightpath.example>",
  "Tom Becker <tom@quarry.example>",
  "Aisha Bello <aisha@fernway.example>",
  "Jonas Weber <jonas@coldharbor.example>",
];

const asks = [
  [
    "Contract redlines",
    "Hi Charlie, legal sent back the redlines on the MSA. Can you take a look and confirm the liability cap works for you before Thursday?",
  ],
  [
    "Pilot kickoff date",
    "Are you free to kick off the pilot on Monday the 3rd? If not, could you suggest two other slots that week?",
  ],
  [
    "Intro to our CFO",
    "Would you be open to a 20 minute call with our CFO next week? She has a few questions about pricing tiers.",
  ],
  [
    "Board deck numbers",
    "Can you send the updated churn and NRR numbers for the board deck by end of day tomorrow?",
  ],
  [
    "Hiring loop feedback",
    "You interviewed Sam yesterday. Could you drop your feedback into the scorecard so we can make a call on Friday?",
  ],
  [
    "Invoice question",
    "Our finance team flagged invoice 1042 as missing a PO number. Could you reissue it with PO-7781?",
  ],
] as const;

const notes = [
  [
    "Notes from today",
    "Thanks for the time today. Sharing my notes for the record, nothing needed from you.",
  ],
  [
    "Re: offsite",
    "Booked the space for the offsite. I'll send the agenda closer to the date.",
  ],
  [
    "Article you might like",
    "Saw this piece on onboarding and thought of our chat last week. No need to reply.",
  ],
] as const;

const automated: readonly Omit<FakeMessageInput, "internalDate">[] = [
  {
    from: "Stripe <notifications@stripe.com>",
    subject: "Your payout is on the way",
    text: "A payout of $18,420.00 is on its way to your bank account ending 4242.",
    headers: { "Auto-Submitted": "auto-generated", "Feedback-ID": "payouts" },
    labelIds: ["INBOX", "UNREAD", "CATEGORY_UPDATES"],
  },
  {
    from: "Lenny's Newsletter <lenny@substack.example>",
    subject: "How the best teams run pricing",
    text: "This week: three pricing teams share what worked.",
    headers: {
      "List-Unsubscribe": "<https://substack.example/unsubscribe>",
      "List-Id": "lenny.substack.example",
    },
    labelIds: ["INBOX", "UNREAD", "CATEGORY_PROMOTIONS"],
  },
  {
    from: "GitHub <notifications@github.com>",
    subject: "[northwind/app] Build failed on main",
    text: "The workflow CI failed for commit 4f2a9c1.",
    headers: { "List-Id": "northwind/app <app.northwind.github.com>" },
    labelIds: ["INBOX", "UNREAD"],
  },
  {
    from: "Linear <no-reply@linear.app>",
    subject: "3 issues assigned to you",
    text: "You have three new issues in the Platform team.",
    headers: {},
    labelIds: ["INBOX", "UNREAD"],
  },
  {
    from: "Calendly <notifications@calendly.com>",
    subject: "New event: Intro call",
    text: "A new event has been scheduled for Thursday at 2pm.",
    headers: { "X-SES-Outgoing": "2026.10.19" },
    labelIds: ["INBOX", "UNREAD"],
  },
];

const messageAt = (now: number, index: number) =>
  now - Math.floor(((index + 1) / TOTAL) * SPREAD_DAYS * DAY_MS);

const messageFor = (index: number, at: number): FakeMessageInput => {
  const person = people[index % people.length] as string;
  switch (index % 10) {
    case 0:
    case 3:
    case 6: {
      const [subject, text] = asks[index % asks.length] ?? asks[0];
      return { from: person, to: OWNER, subject, text, internalDate: at };
    }
    case 1:
    case 8: {
      const [subject, text] = notes[index % notes.length] ?? notes[0];
      return { from: person, to: OWNER, subject, text, internalDate: at };
    }
    case 9:
      return {
        from: `Charlie <${OWNER}>`,
        to: person,
        subject: "Quick follow up",
        text: "Following up on our conversation, happy to help however I can.",
        labelIds: ["SENT"],
        internalDate: at,
      };
    default:
      return {
        ...(automated[index % automated.length] ?? automated[0]),
        to: OWNER,
        internalDate: at,
      } as FakeMessageInput;
  }
};

const program = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const now = yield* Clock.currentTimeMillis;
  for (let index = 0; index < TOTAL; index += 1) {
    yield* fake.deliver(messageFor(index, messageAt(now, index)));
  }
  const runtime = yield* Effect.runtime<GmailFake>();
  yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        hostname: "127.0.0.1",
        port: CONTROL_PORT,
        fetch: async (request) => {
          const input = (await request.json()) as FakeMessageInput;
          const message = await Effect.runPromise(
            fake
              .deliver({ to: OWNER, ...input })
              .pipe(Effect.provide(runtime.context))
          );
          return Response.json(message);
        },
      })
    ),
    (server) => Effect.promise(() => server.stop(true))
  );
  yield* Console.log(
    `fake gmail ${fake.baseUrl} seeded=${TOTAL} control=${CONTROL_PORT}`
  );
  return yield* Effect.never;
});

Effect.runPromise(
  program.pipe(
    Effect.provide(Layer.scoped(GmailFake, makeGmailFake(OWNER))),
    Effect.scoped
  )
);
