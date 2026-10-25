import { expect } from "bun:test";
import { DraftStore } from "@avazal/ai/draft-store";
import { makeJevMemory } from "@avazal/ai/jev-memory";
import { Database } from "@avazal/db/client";
import {
  mailClassification,
  mailDraft,
  mailMessage,
  member,
  user,
} from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import type { MailAccountId } from "@avazal/mail/account";
import { MailJobs } from "@avazal/mail/mail-jobs";
import type { InboxPage } from "@avazal/schema/mail";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { makeFetch } from "../src/app";
import {
  makePushVerifier,
  PushVerifier,
} from "../src/routes/webhooks/push-verifier";
import { withOpenedSubjects } from "./sealed-mail";
import {
  classifyingWorkerHarness,
  connectWithSession,
  eventually,
  linkGmail,
  signUpWithSession,
  wait,
} from "./worker-harness";

const API = "http://127.0.0.1:3003";
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const FIRST_ROW_BUDGET_MS = 10_000;
const NEWEST_ROWS_BUDGET_MS = 2000;
const GMAIL_LATENCY = "200 millis";

const answers = (request: {
  readonly questions: Readonly<Record<string, unknown>>;
  readonly state: unknown;
}) => {
  const subject = (request.state as { email: { subject: string } }).email
    .subject;
  return Object.fromEntries(
    Object.keys(request.questions).map((key) => [
      key,
      key === "needs_reply" && !subject.startsWith("Ask") ? 0.1 : 0.9,
    ])
  );
};

const NoPush = Layer.succeed(
  PushVerifier,
  makePushVerifier({
    jwksUrl: "http://127.0.0.1:9/certs",
    audience: "unused",
    serviceAccount: "unused",
  })
);

const harness = (jev: ReturnType<typeof makeJevMemory>) =>
  classifyingWorkerHarness(jev.layer).pipe(Layer.provideMerge(NoPush));

interface Seeded {
  readonly ask: number;
  readonly automated: number;
  readonly fyi: number;
  readonly old: number;
}

const seedMailbox = (counts: Seeded) =>
  Effect.gen(function* () {
    const fake = yield* GmailFake;
    const now = yield* Clock.currentTimeMillis;
    const person = (index: number) => `Person ${index} <p${index}@client.test>`;
    for (let index = 0; index < 5; index += 1) {
      yield* fake.deliver({
        from: `Owner <${fake.emailAddress}>`,
        to: person(index),
        subject: `Catch up ${index}`,
        text: "Talk soon.",
        labelIds: ["SENT"],
        internalDate: now - 20 * DAY_MS,
      });
    }
    for (let index = 0; index < counts.ask; index += 1) {
      yield* fake.deliver({
        from: person(index % 5),
        to: fake.emailAddress,
        subject: `Ask ${index}`,
        text: "Could you review this and get back to me?",
        internalDate: now - (index + 1) * ((6 * DAY_MS) / counts.ask),
      });
    }
    for (let index = 0; index < counts.fyi; index += 1) {
      yield* fake.deliver({
        from: person(index % 5),
        to: fake.emailAddress,
        subject: `FYI ${index}`,
        text: "No action needed.",
        internalDate: now - (index + 1) * HOUR_MS,
      });
    }
    for (let index = 0; index < counts.old; index += 1) {
      yield* fake.deliver({
        from: person(index % 5),
        to: fake.emailAddress,
        subject: `Ask old ${index}`,
        text: "Are you around next month?",
        internalDate: now - (8 + index) * DAY_MS,
      });
    }
    for (let index = 0; index < counts.automated; index += 1) {
      yield* fake.deliver({
        from: "News <news@letters.test>",
        to: fake.emailAddress,
        subject: `Digest ${index}`,
        text: "This week in news.",
        headers: { "List-Unsubscribe": "<https://letters.test/u>" },
        internalDate: now - index * DAY_MS - HOUR_MS,
      });
    }
  });

const enableDrafts = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({
          userId: member.userId,
          organizationId: member.organizationId,
        })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(eq(user.email, `${slug}@acme.test`))
    );
    yield* (yield* DraftStore).writeSettings(
      { userId: row?.userId ?? "", organizationId: row?.organizationId ?? "" },
      { draftsEnabled: true, instructions: "" },
      new Date(yield* Clock.currentTimeMillis)
    );
  });

const inboxPage = (cookie: string, tab: string) =>
  Effect.gen(function* () {
    const fetch = yield* makeFetch;
    return yield* Effect.promise(async () => {
      const response = await fetch(
        new Request(`${API}/v1/mail/threads?tab=${tab}`, {
          headers: { cookie },
        })
      );
      return (await response.json()) as InboxPage;
    });
  });

const sortedSubjects = (accountId: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          accountId: mailMessage.accountId,
          providerMessageId: mailMessage.providerMessageId,
          subject: mailMessage.subject,
          tab: mailClassification.tab,
          source: mailClassification.source,
          classifiedAt: mailClassification.classifiedAt,
        })
        .from(mailClassification)
        .innerJoin(
          mailMessage,
          eq(mailMessage.id, mailClassification.messageId)
        )
        .where(eq(mailClassification.accountId, accountId))
    )
  ).pipe(Effect.flatMap(withOpenedSubjects));

const draftedSubjects = (accountId: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          accountId: mailMessage.accountId,
          providerMessageId: mailMessage.providerMessageId,
          subject: mailMessage.subject,
        })
        .from(mailDraft)
        .innerJoin(mailMessage, eq(mailMessage.id, mailDraft.messageId))
        .where(eq(mailMessage.accountId, accountId))
    )
  ).pipe(Effect.flatMap(withOpenedSubjects));

const jevSubjects = (jev: ReturnType<typeof makeJevMemory>) =>
  jev
    .calls()
    .map(
      (call) => (call.state as { email: { subject: string } }).email.subject
    );

const quick = makeJevMemory(answers);

it.live(harness(quick), 90_000)("first-run import", (it) => {
  it.effect(
    "fills Needs reply from SSE hints within seconds and spends nothing outside the windows",
    () =>
      Effect.gen(function* () {
        quick.reset();
        yield* seedMailbox({ ask: 12, fyi: 6, old: 10, automated: 10 });
        const fetch = yield* makeFetch;
        const signedUp = yield* signUpWithSession("first-run");
        yield* enableDrafts("first-run");
        const cookie = signedUp.jar.header();
        const stream = yield* Effect.promise(() =>
          Promise.resolve(
            fetch(new Request(`${API}/v1/mail/events`, { headers: { cookie } }))
          )
        );
        const started = Date.now();
        const { accountId } = yield* linkGmail("first-run", signedUp);
        const reader = (stream.body as ReadableStream<Uint8Array>).getReader();
        const decoder = new TextDecoder();
        const firstRowFromHints = Effect.gen(function* () {
          for (;;) {
            const chunk = yield* Effect.promise(() => reader.read());
            if (chunk.done) {
              return null;
            }
            if (!decoder.decode(chunk.value).includes("data: ")) {
              continue;
            }
            const page = yield* inboxPage(cookie, "needs_reply");
            if (page.threads.length > 0) {
              return { page, elapsed: Date.now() - started };
            }
          }
        });
        const first = yield* firstRowFromHints.pipe(
          Effect.timeout("20 seconds")
        );
        yield* Effect.promise(() => reader.cancel());

        const settled = yield* eventually(
          inboxPage(cookie, "other"),
          (page) =>
            page.mailboxes[0]?.status === "Live" &&
            page.mailboxes[0]?.sorting === null,
          30_000
        );
        const sorted = yield* sortedSubjects(accountId);
        yield* eventually(
          draftedSubjects(accountId),
          (rows) => rows.length > 0
        );
        yield* wait(1000);
        const drafted = yield* draftedSubjects(accountId);
        const updates = yield* inboxPage(cookie, "updates");

        expect(first?.elapsed).toBeLessThan(FIRST_ROW_BUDGET_MS);
        expect(first?.page.threads[0]?.subject.startsWith("Ask")).toBe(true);
        expect(jevSubjects(quick).sort()).toEqual(
          [
            ...Array.from({ length: 12 }, (_, index) => `Ask ${index}`),
            ...Array.from({ length: 6 }, (_, index) => `FYI ${index}`),
          ].sort()
        );
        expect(
          sorted
            .filter((row) => row.subject.startsWith("Digest"))
            .map((row) => [row.source, row.tab])
        ).toEqual(Array.from({ length: 10 }, () => ["rule", "updates"]));
        expect(
          sorted.filter((row) => row.subject.startsWith("Ask old"))
        ).toEqual([]);
        expect(updates.counts.updates).toBe(10);
        expect(
          settled.threads.filter((row) => row.subject.startsWith("Ask old"))
            .length
        ).toBe(10);
        expect(settled.threads.some((row) => row.sorting === true)).toBe(false);
        expect(drafted.map((row) => row.subject).sort()).toEqual(["Ask 0"]);
      }).pipe(Effect.scoped)
  );
});

const newest = makeJevMemory(answers, "1 second");

it.live(harness(newest), 90_000)("first-run newest mail", (it) => {
  it.effect(
    "shows the newest mail in All from SSE hints before bodies or sorting finish",
    () =>
      Effect.gen(function* () {
        newest.reset();
        yield* seedMailbox({ ask: 0, fyi: 120, old: 0, automated: 0 });
        yield* (yield* GmailFake).setLatency(GMAIL_LATENCY);
        const fetch = yield* makeFetch;
        const signedUp = yield* signUpWithSession("first-newest");
        const cookie = signedUp.jar.header();
        const stream = yield* Effect.promise(() =>
          Promise.resolve(
            fetch(new Request(`${API}/v1/mail/events`, { headers: { cookie } }))
          )
        );
        const started = Date.now();
        yield* linkGmail("first-newest", signedUp);
        const reader = (stream.body as ReadableStream<Uint8Array>).getReader();
        const decoder = new TextDecoder();
        const firstRows = Effect.gen(function* () {
          for (;;) {
            const chunk = yield* Effect.promise(() => reader.read());
            if (chunk.done) {
              return null;
            }
            if (!decoder.decode(chunk.value).includes("data: ")) {
              continue;
            }
            const page = yield* inboxPage(cookie, "all");
            if (page.threads.length > 0) {
              return { page, elapsed: Date.now() - started };
            }
          }
        });
        const first = yield* firstRows.pipe(Effect.timeout("10 seconds"));
        yield* Effect.promise(() => reader.cancel());

        expect(first?.elapsed).toBeLessThan(NEWEST_ROWS_BUDGET_MS);
        expect(first?.page.threads[0]?.subject).toBe("FYI 0");
        expect(first?.page.mailboxes[0]?.status).toBe("Backfilling");
      }).pipe(Effect.scoped)
  );
});

const twice = makeJevMemory(answers);

it.live(harness(twice), 120_000)("first-run import restarted", (it) => {
  it.effect("a second import while one runs lists every page once", () =>
    Effect.gen(function* () {
      twice.reset();
      const fake = yield* GmailFake;
      const jobs = yield* MailJobs;
      yield* seedMailbox({ ask: 0, fyi: 160, old: 0, automated: 0 });
      const { accountId, session } = yield* connectWithSession("twice");
      yield* jobs.enqueue({
        _tag: "BackfillPage",
        accountId,
        phase: "headers",
      });
      yield* eventually(
        inboxPage(session.jar.header(), "all"),
        (page) => page.mailboxes[0]?.status === "Live",
        60_000
      );
      const listings = (yield* fake.requests())
        .filter(
          (request) =>
            request.path.endsWith("/messages") &&
            request.query.includes("pageToken=")
        )
        .map((request) => new URLSearchParams(request.query).get("pageToken"));

      expect(listings.length).toBeGreaterThan(0);
      expect(new Set(listings).size).toBe(listings.length);
    }).pipe(Effect.scoped)
  );
});

const slow = makeJevMemory(answers, "1 second");

it.live(harness(slow), 120_000)("first-run import under load", (it) => {
  it.effect(
    "new mail that arrives mid-import is sorted before the import finishes",
    () =>
      Effect.gen(function* () {
        slow.reset();
        const fake = yield* GmailFake;
        const jobs = yield* MailJobs;
        yield* seedMailbox({ ask: 60, fyi: 0, old: 0, automated: 0 });
        const { accountId, session } = yield* connectWithSession("busy");
        const cookie = session.jar.header();
        yield* eventually(
          sortedSubjects(accountId),
          (rows) => rows.length > 0,
          20_000
        );
        const arrived = yield* fake.deliver({
          from: "Person 1 <p1@client.test>",
          to: fake.emailAddress,
          subject: "Ask now",
          text: "Quick one, can you confirm today?",
        });
        yield* jobs.enqueue({
          _tag: "Sync",
          accountId,
          historyId: String(arrived.historyId),
        });
        const whenNewSorted = yield* eventually(
          sortedSubjects(accountId),
          (rows) => rows.some((row) => row.subject === "Ask now"),
          20_000
        );
        const progress = (yield* inboxPage(cookie, "needs_reply")).mailboxes[0]
          ?.sorting;

        expect(
          whenNewSorted.find((row) => row.subject === "Ask now")?.tab
        ).toBe("needs_reply");
        expect(whenNewSorted.length).toBeLessThan(61);
        expect(progress?.total).toBe(61);
        expect((progress?.sorted ?? 61) < 61).toBe(true);
      }).pipe(Effect.scoped)
  );
});

const paged = makeJevMemory(answers);

it.live(harness(paged), 120_000)("first-run import past page one", (it) => {
  it.effect(
    "drafts for the last day once the sender's history lands on a later page",
    () =>
      Effect.gen(function* () {
        paged.reset();
        const fake = yield* GmailFake;
        const now = yield* Clock.currentTimeMillis;
        yield* fake.deliver({
          from: `Owner <${fake.emailAddress}>`,
          to: "Pat <pat@client.test>",
          subject: "Catch up",
          text: "Talk soon.",
          labelIds: ["SENT"],
          internalDate: now - 20 * DAY_MS,
        });
        for (let index = 0; index < 110; index += 1) {
          yield* fake.deliver({
            from: "News <news@letters.test>",
            to: fake.emailAddress,
            subject: `Digest ${index}`,
            text: "This week in news.",
            headers: { "List-Unsubscribe": "<https://letters.test/u>" },
            internalDate: now - 3 * HOUR_MS - index * HOUR_MS,
          });
        }
        yield* fake.deliver({
          from: "Pat <pat@client.test>",
          to: fake.emailAddress,
          subject: "Ask Pat",
          text: "Could you review this and get back to me?",
          internalDate: now - 2 * HOUR_MS,
        });
        const signedUp = yield* signUpWithSession("paged");
        yield* enableDrafts("paged");
        const { accountId } = yield* linkGmail("paged", signedUp);

        const drafted = yield* eventually(
          draftedSubjects(accountId),
          (rows) => rows.length > 0,
          60_000
        );

        expect(drafted.map((row) => row.subject)).toEqual(["Ask Pat"]);
      }).pipe(Effect.scoped)
  );
});
