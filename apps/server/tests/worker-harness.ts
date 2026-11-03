import { makeDraftModelScripted } from "@avazal/ai/draft-model-scripted";
import type { Jev } from "@avazal/ai/jev";
import { makeJevMemory } from "@avazal/ai/jev-memory";
import { ReadyMessagesLive } from "@avazal/ai/ready-messages";
import { TestAiQueue } from "@avazal/ai/test-ai-queue";
import { Auth } from "@avazal/auth";
import { AuthConfig } from "@avazal/auth/config";
import { Membership, MembershipLive } from "@avazal/auth/membership";
import { OrganizationBrand } from "@avazal/auth/organization-brand";
import { OrganizationSeeder } from "@avazal/auth/organization-seeder";
import { OrganizationSettingsLive } from "@avazal/auth/organization-settings";
import { CalendarSync } from "@avazal/calendar/calendar-sync";
import { CalendarConfig } from "@avazal/calendar/google-calendar";
import { ContactJobsLive } from "@avazal/contacts/contact-jobs";
import { ContactProjectionLive } from "@avazal/contacts/contact-projection";
import { ContactReadyMessages } from "@avazal/contacts/contact-ready-messages";
import { PeopleConfig } from "@avazal/contacts/google-people";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import {
  gmailSyncRow,
  googleSyncState,
  mailAccount,
  mailEvent,
  user,
} from "@avazal/db/schema";
import { ANY_HOST, TestDnsResolver } from "@avazal/deliverability/dns-resolver";
import { GooglePostmasterLive } from "@avazal/deliverability/google-postmaster";
import { GoogleWebRiskLive } from "@avazal/deliverability/google-web-risk";
import { PostmasterConfig } from "@avazal/deliverability/postmaster-config";
import { RampConfig } from "@avazal/deliverability/ramp-config";
import { WebRiskConfig } from "@avazal/deliverability/web-risk-config";
import { TestDocumentContentStore } from "@avazal/documents/testing";
import { EmailLive } from "@avazal/email";
import { EmailConfig } from "@avazal/email/config";
import { GmailConfig } from "@avazal/gmail/config";
import { GmailQuotaLive } from "@avazal/gmail/quota";
import { GmailFake, GmailFakeLive } from "@avazal/gmail-fake";
import { TestJobQueue } from "@avazal/jobs/test-job-queue";
import { KeyLifecycleLive } from "@avazal/keys/key-lifecycle-live";
import { OrganizationDeletionLive } from "@avazal/keys/organization-keys";
import { type MailAccountId, toMailAccountId } from "@avazal/mail/account";
import { OutboxConfig } from "@avazal/mail/outbox-config";
import { ReadyMessagesNoop } from "@avazal/mail/ready-messages";
import { TestAttachmentStore } from "@avazal/mail/test-attachment-store";
import { TestOutboxQueue } from "@avazal/mail/test-outbox-queue";
import { scopesFor } from "@avazal/schema/deliverability";
import { UserId } from "@avazal/schema/principal";
import { SlackConfig } from "@avazal/slack/config";
import { SlackFake, SlackFakeLive } from "@avazal/slack-fake";
import {
  browserSession,
  type Session,
  signUp,
} from "@avazal/testing/auth-session";
import { TestDatabase } from "@avazal/testing/test-database";
import { FetchHttpClient } from "@effect/platform";
import { asc, eq } from "drizzle-orm";
import { Duration, Effect, Layer, Option, Redacted } from "effect";
import { DevSandbox, type DevSandboxShape } from "../src/dev/dev-sandbox";
import { AiServicesLive } from "../src/layers/ai";
import { SendChecksLive } from "../src/layers/deliverability";
import { FeaturesLive } from "../src/layers/features";
import { MailProviderLive } from "../src/layers/mail";
import { AiWorkerLive } from "../src/worker/ai-worker-live";
import { OutboxWorkerLive } from "../src/worker/outbox-worker-live";
import { MailWorkerLive } from "../src/worker/worker-live";
import { TestBilling } from "./test-billing";

const API_ORIGIN = "http://127.0.0.1:3003";
const WEB_URL = "http://localhost:3005";

export const BRANDED_DOMAIN = "branded.test";

export const TEST_BRAND = {
  logo: "https://cdn.test/branded-icon.png",
  darkLogo: null,
  monochrome: "dark",
  title: "Branded Inc",
} as const;

export const CALENDAR_WEBHOOK = "http://127.0.0.1:3013/webhooks/calendar";

export const TEST_APP_ID = "A0FAKEAPP";
export const TEST_BOT_USER = "U0FAKEBOT";
const TEST_SLACK_SIGNING_SECRET = "test-slack-signing-secret";

const SlackConfigs = Layer.effect(
  SlackConfig,
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const botToken = yield* fake.grantBotToken(TEST_APP_ID, TEST_BOT_USER);
    return {
      apiUrl: fake.apiUrl,
      appId: Option.some(TEST_APP_ID),
      appListed: true,
      canvasRichWrites: true,
      appToken: Option.none(),
      botToken: Option.some(Redacted.make(botToken)),
      signingSecret: Option.some(Redacted.make(TEST_SLACK_SIGNING_SECRET)),
      socketMode: false,
    };
  })
);

const FakeConfigs = Layer.effectContext(
  Effect.map(Effect.zip(GmailFake, SlackFake), ([fake, slack]) =>
    Layer.mergeAll(
      Layer.succeed(WebRiskConfig, {
        apiUrl: fake.baseUrl,
        apiKey: Option.some(Redacted.make("test-web-risk-key")),
      }),
      Layer.succeed(PostmasterConfig, { apiUrl: fake.baseUrl }),
      Layer.succeed(PeopleConfig, { apiUrl: fake.baseUrl }),
      Layer.succeed(CalendarConfig, {
        apiUrl: fake.baseUrl,
        webhookUrl: Option.some(CALENDAR_WEBHOOK),
      }),
      Layer.succeed(GmailConfig, {
        gmailApiUrl: fake.baseUrl,
        revokeUrl: fake.revokeUrl,
        pubsubTopic: "projects/test/topics/gmail",
        requestTimeout: Duration.infinity,
      }),
      Layer.succeed(AuthConfig, {
        github: undefined,
        google: undefined,
        gmail: {
          clientId: "test-client",
          clientSecret: Redacted.make("test-secret"),
          authorizationUrl: `${fake.baseUrl}/o/oauth2/v2/auth`,
          tokenUrl: fake.tokenUrl,
          userInfoUrl: `${fake.baseUrl}/userinfo`,
        },
        slack: {
          clientId: "fake-client-id",
          clientSecret: Redacted.make("fake-client-secret"),
          authorizationUrl: slack.authorizeUrl,
          tokenUrl: slack.tokenUrl,
          apiUrl: slack.apiUrl,
        },
        secret: Redacted.make("test-secret-at-least-32-characters-long"),
        trustedOrigins: [WEB_URL],
        url: API_ORIGIN,
      })
    )
  ).pipe(Effect.flatMap(Layer.build), Effect.scoped)
);

const Infrastructure = Layer.mergeAll(
  FakeConfigs,
  SlackConfigs,
  EmailLive.pipe(
    Layer.provide(
      Layer.succeed(EmailConfig, {
        apiKey: Option.none(),
        appName: "Avazal",
        from: "Avazal <test@example.com>",
      })
    )
  ),
  Layer.succeed(OrganizationSeeder, { seed: async () => undefined }),
  Layer.succeed(OrganizationBrand, {
    lookup: (domain) =>
      domain === BRANDED_DOMAIN
        ? Effect.succeedSome(TEST_BRAND)
        : Effect.succeedNone,
  }),
  GmailQuotaLive,
  FetchHttpClient.layer,
  TestJobQueue,
  TestOutboxQueue,
  TestDnsResolver({ mx: { [ANY_HOST]: ["mx.fake.test"] } }),
  TestAttachmentStore,
  ContactJobsLive.pipe(Layer.provide(TestJobQueue)),
  KeyLifecycleLive.pipe(Layer.provide(TestJobQueue)),
  OrganizationDeletionLive,
  ContactProjectionLive
).pipe(
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(
    Layer.mergeAll(TestDatabase, GmailFakeLive, SlackFakeLive, TestBilling)
  )
);

const jev = makeJevMemory((request) =>
  Object.fromEntries(Object.keys(request.questions).map((key) => [key, 0]))
);

const draftModel = makeDraftModelScripted(() => ({
  _tag: "Object",
  value: { body: "Sounds good.", gaps: [] },
}));

export const TEST_OUTBOX_CONFIG = {
  undo: Duration.zero,
  retryBase: Duration.millis(50),
  lease: Duration.seconds(2),
  maxAttempts: 8,
  recheckAfter: Duration.minutes(1),
  sweepLimit: 500,
  settleGrace: Duration.millis(200),
};

export const TEST_RAMP = {
  startPerDay: 20,
  weeklyGrowth: 1.2,
  weeks: 6,
  workdayStartHour: 0,
};

const SendChecks = Layer.merge(
  SendChecksLive.pipe(
    Layer.provide(
      Layer.mergeAll(GoogleWebRiskLive, Layer.succeed(RampConfig, TEST_RAMP))
    )
  ),
  GooglePostmasterLive
);

const aiServices = (
  jevLayer: Layer.Layer<Jev>,
  outbox: typeof OutboxConfig.Service = TEST_OUTBOX_CONFIG
) =>
  Layer.merge(AiServicesLive, OrganizationSettingsLive).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(OutboxConfig, outbox),
        draftModel.layer,
        TestAiQueue,
        jevLayer
      )
    )
  );

const aiHarness = (outbox: typeof OutboxConfig.Service) =>
  aiServices(jev.layer, outbox).pipe(
    Layer.provideMerge(
      ContactReadyMessages.pipe(Layer.provide(ReadyMessagesNoop))
    )
  );

const TestFeaturesLive = FeaturesLive.pipe(
  Layer.provide(TestDocumentContentStore)
);

export const servicesHarness = (
  sandbox: DevSandboxShape,
  outbox: typeof OutboxConfig.Service
) =>
  TestFeaturesLive.pipe(
    Layer.provideMerge(aiHarness(outbox)),
    Layer.provideMerge(SendChecks),
    Layer.provideMerge(MailProviderLive),
    Layer.provideMerge(Infrastructure),
    Layer.provideMerge(Layer.succeed(DevSandbox, sandbox))
  );

export const classifyingWorkerHarness = (jevLayer: Layer.Layer<Jev>) =>
  Layer.mergeAll(MailWorkerLive, AiWorkerLive).pipe(
    Layer.provideMerge(TestFeaturesLive),
    Layer.provideMerge(
      ContactReadyMessages.pipe(
        Layer.provide(ReadyMessagesLive),
        Layer.provideMerge(aiServices(jevLayer))
      )
    ),
    Layer.provideMerge(SendChecks),
    Layer.provideMerge(MailProviderLive),
    Layer.provideMerge(Infrastructure),
    Layer.provideMerge(Layer.succeed(DevSandbox, { enabled: false }))
  );

export const ServicesHarness = servicesHarness(
  { enabled: false },
  TEST_OUTBOX_CONFIG
);

export const workerHarness = (
  sandbox: DevSandboxShape,
  outbox: typeof OutboxConfig.Service = TEST_OUTBOX_CONFIG
) =>
  Layer.merge(MailWorkerLive, OutboxWorkerLive).pipe(
    Layer.provideMerge(servicesHarness(sandbox, outbox))
  );

export const WorkerHarness = workerHarness({ enabled: false });

export const wait = (millis: number) =>
  Effect.promise(() => new Promise((resolve) => setTimeout(resolve, millis)));

export const eventually = <A, R>(
  probe: Effect.Effect<A, never, R>,
  done: (value: A) => boolean,
  timeoutMillis = 15_000
) =>
  Effect.gen(function* () {
    const start = Date.now();
    for (;;) {
      const value = yield* probe;
      if (done(value)) {
        return value;
      }
      if (Date.now() - start > timeoutMillis) {
        return yield* Effect.die(
          `condition not met: ${JSON.stringify(value, (_, v) => (typeof v === "bigint" ? v.toString() : v))}`
        );
      }
      yield* wait(100);
    }
  });

export const openWorkspace = (email: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [found] = yield* Effect.promise(() =>
      db.select({ id: user.id }).from(user).where(eq(user.email, email))
    );
    const membership = yield* Membership;
    return yield* membership.resolve(
      UserId.make(found?.id ?? "missing"),
      Option.none()
    );
  }).pipe(Effect.provide(MembershipLive));

export const signUpAndOpen = (session: Session, email: string) =>
  Effect.zipRight(signUp(session, email), openWorkspace(email));

export const signUpWithSession = (slug: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = browserSession(
      (request) => auth.handler(request),
      API_ORIGIN,
      WEB_URL
    );
    yield* signUpAndOpen(session, `${slug}@acme.test`);
    return session;
  });

export const connectWithSession = (slug: string) =>
  Effect.flatMap(signUpWithSession(slug), (session) =>
    linkGmail(slug, session)
  );

export const linkGmail = (
  slug: string,
  session: Effect.Effect.Success<ReturnType<typeof signUpWithSession>>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    yield* Effect.promise(async () => {
      const started = await session.post("/api/auth/oauth2/link", {
        providerId: "gmail",
        callbackURL: `${WEB_URL}/inbox`,
      });
      const { url } = (await started.json()) as { url: string };
      const state = new URL(url).searchParams.get("state") ?? "";
      await session.get(
        `/api/auth/oauth2/callback/gmail?code=${slug}&state=${state}`
      );
    });
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: mailAccount.id })
        .from(mailAccount)
        .innerJoin(user, eq(user.id, mailAccount.userId))
        .where(eq(user.email, `${slug}@acme.test`))
    );
    return { accountId: toMailAccountId(row?.id), session };
  });

export const connectWithCalendar = (slug: string) =>
  Effect.gen(function* () {
    const connected = yield* connectWithSession(slug);
    const db = yield* Database;
    yield* Effect.promise(async () => {
      const mine = eq(mailAccount.id, connected.accountId);
      const [row] = await db
        .select({ scope: mailAccount.scope })
        .from(mailAccount)
        .where(mine);
      const scope = [row?.scope, ...scopesFor(["calendar"])]
        .filter(Boolean)
        .join(" ");
      await db.update(mailAccount).set({ status: "Live", scope }).where(mine);
    });
    yield* (yield* CalendarSync).backfill(connected.accountId);
    return connected;
  });

export const connect = (slug: string) =>
  Effect.map(connectWithSession(slug), ({ accountId }) => accountId);

export const events = (accountId: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          seq: mailEvent.seq,
          type: mailEvent.type,
          payload: mailEvent.payload,
        })
        .from(mailEvent)
        .where(eq(mailEvent.accountId, accountId))
        .orderBy(asc(mailEvent.seq))
    )
  );

export const accountState = (accountId: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [row] = await db
        .select({
          status: mailAccount.status,
          cursor: googleSyncState.cursor,
          backfillCompletedAt: googleSyncState.backfillCompletedAt,
          watchExpiresAt: googleSyncState.watchExpiresAt,
        })
        .from(mailAccount)
        .innerJoin(googleSyncState, gmailSyncRow(mailAccount.id))
        .where(eq(mailAccount.id, accountId));
      return row;
    })
  );
