import { makeDraftModelScripted } from "@avazal/ai/services/drafts/draft-model-scripted";
import type { Jev } from "@avazal/ai/services/jev/jev";
import { makeJevMemory } from "@avazal/ai/services/jev/jev-memory";
import { ReadyMessagesLive } from "@avazal/ai/services/outbox/ready-messages-live";
import { TestAiQueue } from "@avazal/ai/services/queue/test-ai-queue";
import { Auth } from "@avazal/auth";
import { AgentAccessLive } from "@avazal/auth/agents/agent-access";
import { AuthConfig } from "@avazal/auth/config";
import { Membership, MembershipLive } from "@avazal/auth/membership/membership";
import { OrganizationBrand } from "@avazal/auth/organizations/organization-brand";
import { OrganizationSettingsLive } from "@avazal/auth/organizations/organization-settings";
import { CalendarConfig } from "@avazal/calendar/services/calendar-config";
import { CalendarSync } from "@avazal/calendar/services/calendar-sync";
import { ContactJobsLive } from "@avazal/contacts/services/contact-jobs";
import { ContactReadyMessages } from "@avazal/contacts/services/contact-ready-messages";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import {
  gmailSyncRow,
  googleSyncState,
  mailAccount,
  user,
} from "@avazal/db/schema";
import { TestDocumentContentStore } from "@avazal/documents/testing/testing";
import { EmailLive } from "@avazal/email";
import { EmailConfig } from "@avazal/email/config";
import { GmailFake, GmailFakeLive } from "@avazal/fakes/gmail/gmail-fake";
import { LinearFake, LinearFakeLive } from "@avazal/fakes/linear/linear-fake";
import { SlackFake, SlackFakeLive } from "@avazal/fakes/slack/slack-fake";
import { GmailConfig } from "@avazal/gmail/config";
import { GmailQuotaLive } from "@avazal/gmail/transport/quota";
import { TestJobQueue } from "@avazal/jobs/test-job-queue";
import { linearConfigAt } from "@avazal/linear/linear-config";
import { ReadyMessagesNoop } from "@avazal/mail/ports/ready-messages";
import { TestAttachmentStore } from "@avazal/mail/services/attachments/test-attachment-store";
import { OutboxConfig } from "@avazal/mail/services/outbox/outbox-config";
import { TestOutboxQueue } from "@avazal/mail/services/outbox/test-outbox-queue";
import { mailEventsOf } from "@avazal/mail/testing/mailboxes/fake-gmail-account";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import { UserId } from "@avazal/schema/principal";
import { scopesFor } from "@avazal/schema/providers/capability";
import { SlackConfig } from "@avazal/slack/config";
import {
  browserSession,
  linkGmail as linkProviderGmail,
  type Session,
  signUp,
} from "@avazal/testing/auth-session";
import { TestDatabase } from "@avazal/testing/test-database";
import { FetchHttpClient } from "@effect/platform";
import { eq } from "drizzle-orm";
import { Duration, Effect, Layer, Option, Redacted } from "effect";
import { KeyLifecycleLive } from "@/keys/repositories/key-lifecycle-live";
import { OrganizationDeletionLive } from "@/keys/repositories/organization-deletion-live";
import {
  NativeSlackOrganizations,
  NativeSlackServerLive,
} from "../../src/agents/native-slack-pilot";
import { AssistantCallsNoop } from "../../src/assistant/run-assistant-call";
import { DemoContactProjectionLive } from "../../src/dev/demo-contacts";
import { DevSandbox, type DevSandboxShape } from "../../src/dev/dev-sandbox";
import { AgentsLive, withRunControl } from "../../src/layers/agents";
import { AiServicesLive } from "../../src/layers/ai";
import {
  AmbientLive,
  withAssistant,
  withBrain,
  withTriggerDispatch,
  withTriggerTry,
} from "../../src/layers/ambient";
import { FeaturesLive } from "../../src/layers/features";
import { MailProviderLive } from "../../src/layers/mail";
import { triggerDescribeWith } from "../../src/layers/trigger-describe";
import { AiWorkerLive } from "../../src/worker/ai-worker-live";
import { DueWakesLive } from "../../src/worker/due-wakes";
import { OutboxWorkerLive } from "../../src/worker/outbox-worker-live";
import { MailWorkerLive } from "../../src/worker/worker-live";
import { TestBilling } from "../test-billing";

process.env.WORKER_WARM_UP_SECONDS = "0";

export const API_ORIGIN = "http://127.0.0.1:3003";
export const WEB_URL = "http://localhost:3005";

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
export const TEST_SLACK_SIGNING_SECRET = "test-slack-signing-secret";

const SlackConfigs = Layer.effect(
  SlackConfig,
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    yield* fake.grantBotToken(TEST_APP_ID, TEST_BOT_USER);
    return {
      apiUrl: fake.apiUrl,
      appId: Option.some(TEST_APP_ID),
      appListed: true,
      canvasRichWrites: true,
      appToken: Option.none(),
      signingSecret: Option.some(Redacted.make(TEST_SLACK_SIGNING_SECRET)),
      socketMode: false,
    };
  })
);

export const TEST_LINEAR_WEBHOOK_SECRET = "test-linear-webhook-secret";

const LinearConfigs = Layer.unwrapEffect(
  Effect.map(LinearFake, (fake) =>
    linearConfigAt({
      origin: fake.baseUrl,
      clientId: fake.clientId,
      clientSecret: fake.clientSecret,
      webhookSecret: TEST_LINEAR_WEBHOOK_SECRET,
    })
  )
);

const FakeConfigs = Layer.effectContext(
  Effect.map(Effect.zip(GmailFake, SlackFake), ([fake, slack]) =>
    Layer.mergeAll(
      Layer.succeed(CalendarConfig, {
        apiUrl: fake.baseUrl,
        requestTimeout: Duration.infinity,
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
          openIdDiscoveryUrl: slack.openIdDiscoveryUrl,
        },
        secret: Redacted.make("test-secret-at-least-32-characters-long"),
        trustedOrigins: [WEB_URL],
        url: API_ORIGIN,
      })
    )
  ).pipe(Effect.flatMap(Layer.build), Effect.scoped)
);

const infrastructureWith = (slack: typeof SlackFakeLive) =>
  Layer.mergeAll(
    FakeConfigs,
    SlackConfigs,
    LinearConfigs,
    EmailLive.pipe(
      Layer.provide(
        Layer.succeed(EmailConfig, {
          apiKey: Option.none(),
          appName: "Avazal",
          from: "Avazal <test@example.com>",
        })
      )
    ),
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
    TestAttachmentStore,
    ContactJobsLive.pipe(Layer.provide(TestJobQueue)),
    KeyLifecycleLive.pipe(Layer.provide(TestJobQueue)),
    OrganizationDeletionLive,
    DemoContactProjectionLive,
    DueWakesLive
  ).pipe(
    Layer.provideMerge(CryptoMemoryKmsLive),
    Layer.provideMerge(
      Layer.mergeAll(
        TestDatabase,
        GmailFakeLive,
        slack,
        LinearFakeLive,
        TestBilling
      )
    )
  );

const jev = makeJevMemory((request) =>
  Object.fromEntries(Object.keys(request.questions).map((key) => [key, 0]))
);

export const draftModel = makeDraftModelScripted(() => ({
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

const domainHarness = (
  ai: ReturnType<typeof aiHarness>,
  sandbox: DevSandboxShape,
  nativeOrganizations: ReadonlySet<string> = new Set(),
  slack = SlackFakeLive
) =>
  Layer.merge(
    withAssistant(
      FeaturesLive.pipe(
        Layer.provide(TestDocumentContentStore),
        Layer.provideMerge(ai),
        Layer.provideMerge(AgentAccessLive),
        Layer.provideMerge(
          AmbientLive.pipe(Layer.provideMerge(NativeSlackServerLive))
        ),
        Layer.provideMerge(triggerDescribeWith(draftModel.layer)),
        Layer.provideMerge(AgentsLive),
        Layer.provideMerge(MailProviderLive),
        withRunControl,
        withTriggerDispatch,
        withTriggerTry,
        withBrain,
        Layer.provide(
          Layer.succeed(NativeSlackOrganizations, nativeOrganizations)
        ),
        Layer.provideMerge(infrastructureWith(slack)),
        Layer.provideMerge(Layer.succeed(DevSandbox, sandbox))
      )
    ),
    AssistantCallsNoop
  );

export const servicesHarness = (
  sandbox: DevSandboxShape,
  outbox: typeof OutboxConfig.Service,
  nativeOrganizations?: ReadonlySet<string>,
  slack?: typeof SlackFakeLive
) => domainHarness(aiHarness(outbox), sandbox, nativeOrganizations, slack);

export const classifyingWorkerHarness = (
  jevLayer: Layer.Layer<Jev>,
  sandbox: DevSandboxShape = { enabled: false }
) =>
  Layer.mergeAll(MailWorkerLive, AiWorkerLive).pipe(
    Layer.provideMerge(
      domainHarness(
        ContactReadyMessages.pipe(
          Layer.provide(ReadyMessagesLive),
          Layer.provideMerge(aiServices(jevLayer))
        ),
        sandbox
      )
    )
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

export const authSession = Effect.map(Auth, (auth) =>
  browserSession((request) => auth.handler(request), API_ORIGIN, WEB_URL)
);

const signedUp = (slug: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    const opened = yield* signUpAndOpen(session, `${slug}@acme.test`);
    return { session, opened };
  });

export const signUpWithSession = (slug: string) =>
  Effect.map(signedUp(slug), ({ session }) => session);

export const signUpAsOwner = (slug: string) =>
  Effect.gen(function* () {
    const { session, opened } = yield* signedUp(slug);
    if (Option.isNone(opened)) {
      return yield* Effect.dieMessage(`${slug} has no organization`);
    }
    const { userId, organizationId } = opened.value;
    return { session, owner: { userId, organizationId } };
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
    yield* linkProviderGmail(session, `${WEB_URL}/inbox`, slug);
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

export const events = mailEventsOf;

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
