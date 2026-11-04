import { makeConnectionsMemory } from "@avazal/auth/connections";
import { ContactJobs } from "@avazal/contacts/contact-jobs";
import type { ContactJob } from "@avazal/contacts/jobs";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { account } from "@avazal/db/schema";
import { GmailFake, GmailFakeLive } from "@avazal/gmail-fake";
import { MailAccountId } from "@avazal/mail/account";
import { MailAccounts, MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailTokensLive } from "@avazal/mail/mail-tokens";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { FetchHttpClient } from "@effect/platform";
import { Clock, Duration, Effect, Layer, Option } from "effect";
import type { CalendarJob } from "../src/domain/jobs";
import { CalendarsLive } from "../src/repositories/calendars";
import { CalendarEventsLive } from "../src/repositories/events";
import { CalendarConfig } from "../src/services/calendar-config";
import { CalendarJobs } from "../src/services/calendar-jobs";
import { CalendarSyncLive } from "../src/services/calendar-sync";
import { GoogleCalendarLive } from "../src/services/google-calendar";

const connections = makeConnectionsMemory();

const CryptoOnLiveClock = Layer.scopedContext(
  Effect.withClock(Layer.build(CryptoMemoryKmsLive), Clock.make())
);

const CalendarConfigFromFake = Layer.effect(
  CalendarConfig,
  Effect.map(GmailFake, (fake) => ({
    apiUrl: fake.baseUrl,
    requestTimeout: Duration.seconds(30),
    webhookUrl: Option.some(`${fake.baseUrl}/__test/calendar-webhook`),
  }))
);

export const enqueued: CalendarJob[] = [];

const CalendarJobsRecorded = Layer.succeed(
  CalendarJobs,
  CalendarJobs.of({
    enqueue: (job) =>
      Effect.sync(() => {
        enqueued.push(job);
      }),
  })
);

export const contactJobs: ContactJob[] = [];

const ContactJobsRecorded = Layer.succeed(
  ContactJobs,
  ContactJobs.of({
    enqueue: (job) =>
      Effect.sync(() => {
        contactJobs.push(job);
      }),
  })
);

export const calendarHarness = (provider: typeof GoogleCalendarLive) =>
  CalendarSyncLive.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        provider,
        CalendarsLive,
        CalendarEventsLive,
        CalendarJobsRecorded,
        ContactJobsRecorded
      )
    ),
    Layer.provideMerge(Layer.mergeAll(MailTokensLive, CalendarConfigFromFake)),
    Layer.provideMerge(
      Layer.mergeAll(connections.layer, MailAccountsLive, FetchHttpClient.layer)
    ),
    Layer.provideMerge(CryptoOnLiveClock),
    Layer.provideMerge(Layer.mergeAll(TestDatabase, GmailFakeLive))
  );

export const CalendarHarness = calendarHarness(GoogleCalendarLive);

const issueToken = (tokenUrl: string) =>
  Effect.promise(async () => {
    const response = await fetch(tokenUrl, {
      method: "POST",
      body: new URLSearchParams({ grant_type: "authorization_code" }),
    });
    return ((await response.json()) as { access_token: string }).access_token;
  });

export const connectAccount = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* GmailFake;
    const db = yield* Database;
    const mailboxes = yield* MailAccounts;
    const { organizationId, userId } = yield* seedOrganization(slug);
    const sub = `sub-${slug}`;
    yield* Effect.promise(() =>
      db.insert(account).values({
        id: `acct_${slug}`,
        accountId: sub,
        providerId: "gmail",
        userId,
        createdAt: new Date(0),
        updatedAt: new Date(0),
      })
    );
    const accountId = yield* mailboxes
      .create({
        id: MailAccountId.make(`macc_${slug}`),
        organizationId,
        userId,
        authAccountId: `acct_${slug}`,
        provider: "gmail",
        email: fake.emailAddress,
        now: new Date(0),
      })
      .pipe(Effect.flatMap(Effect.fromNullable), Effect.orDie);
    for (const signal of ["BackfillStarted", "BackfillCompleted"] as const) {
      yield* mailboxes.applySignal(accountId, { _tag: signal }, new Date(0));
    }
    connections.control.grant(sub, yield* issueToken(fake.tokenUrl));
    return { accountId, organizationId, userId };
  });
