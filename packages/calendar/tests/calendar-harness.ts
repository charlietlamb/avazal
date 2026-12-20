import { makeConnectionsMemory } from "@avazal/auth/connections/connections";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { GmailFake, GmailFakeLive } from "@avazal/fakes/gmail/gmail-fake";
import { MailAccountsLive } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailTokensLive } from "@avazal/mail/services/mailboxes/mail-tokens";
import { connectFakeGmailAccount } from "@avazal/mail/testing/mailboxes/fake-gmail-account";
import { FetchHttpClient } from "@effect/platform";
import { Clock, Duration, Effect, Layer, Option } from "effect";
import type { CalendarJob } from "../src/domain/jobs";
import { CalendarContacts } from "../src/ports/calendar-contacts";
import { CalendarsLive } from "../src/repositories/calendars";
import { CalendarEventsLive } from "../src/repositories/events";
import { CalendarConfig } from "../src/services/calendar-config";
import { CalendarJobs } from "../src/services/calendar-jobs";
import { CalendarSyncLive } from "../src/services/calendar-sync";
import { GoogleCalendarLive } from "../src/services/google-calendar";

const connections = makeConnectionsMemory();

const CryptoOnLiveClock = Layer.scopedContext(
  Effect.withClock(Layer.build(WorkspaceCryptoMemoryKmsLive), Clock.make())
);

const calendarConfigFromFake = (webhookEnabled: boolean) =>
  Layer.effect(
    CalendarConfig,
    Effect.map(GmailFake, (fake) => ({
      apiUrl: fake.baseUrl,
      requestTimeout: Duration.seconds(30),
      webhookUrl: webhookEnabled
        ? Option.some(`${fake.baseUrl}/__test/calendar-webhook`)
        : Option.none(),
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

export const meetingProjections: {
  readonly accountId: string;
  readonly syncedAt: Date;
}[] = [];

const CalendarContactsRecorded = Layer.succeed(
  CalendarContacts,
  CalendarContacts.of({
    projectMeetings: (accountId, syncedAt) =>
      Effect.sync(() => {
        meetingProjections.push({ accountId, syncedAt });
      }),
    latestThread: () => Effect.succeed(Option.none()),
  })
);

export const calendarHarness = (
  provider: typeof GoogleCalendarLive,
  webhookEnabled = true
) =>
  CalendarSyncLive.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        provider,
        CalendarsLive,
        CalendarEventsLive,
        CalendarJobsRecorded,
        CalendarContactsRecorded
      )
    ),
    Layer.provideMerge(
      Layer.mergeAll(MailTokensLive, calendarConfigFromFake(webhookEnabled))
    ),
    Layer.provideMerge(
      Layer.mergeAll(connections.layer, MailAccountsLive, FetchHttpClient.layer)
    ),
    Layer.provideMerge(CryptoOnLiveClock),
    Layer.provideMerge(Layer.mergeAll(TestDatabase, GmailFakeLive))
  );

export const CalendarHarness = calendarHarness(GoogleCalendarLive);

export const connectAccount = (slug: string) =>
  Effect.map(
    connectFakeGmailAccount(slug, { grant: connections.control.grant }),
    ({ accountId, organizationId, userId }) => ({
      accountId,
      organizationId,
      userId,
    })
  );
