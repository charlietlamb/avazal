import { makeConnectionsMemory } from "@avazal/auth/connections";
import { BillingOff } from "@avazal/billing/billing";
import { CalendarConfig } from "@avazal/calendar/calendar-config";
import { GoogleCalendarLive } from "@avazal/calendar/google-calendar";
import { ContactProjectionLive } from "@avazal/contacts/contact-projection";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { account } from "@avazal/db/schema";
import { GmailConfig } from "@avazal/gmail/config";
import { GmailProviderLive } from "@avazal/gmail/gmail-provider";
import { GmailQuotaLive } from "@avazal/gmail/quota";
import { GmailFake, GmailFakeLive } from "@avazal/gmail-fake";
import { JobQueue, Outcome } from "@avazal/jobs";
import { TestJobQueue } from "@avazal/jobs/test-job-queue";
import { MailAccountId } from "@avazal/mail/account";
import { AttachmentStoreMemory } from "@avazal/mail/attachment-store-memory";
import { DeliveryReportsNoop } from "@avazal/mail/delivery-reports";
import { decodeMailJob } from "@avazal/mail/jobs";
import { MailAccounts, MailAccountsLive } from "@avazal/mail/mail-accounts";
import { MailJobsLive } from "@avazal/mail/mail-jobs";
import { MailProvider } from "@avazal/mail/mail-provider";
import { MailStore, MailStoreLive } from "@avazal/mail/mail-store";
import { MailSync, MailSyncLive } from "@avazal/mail/mail-sync";
import { MailTokensLive } from "@avazal/mail/mail-tokens";
import { MailboxReconnectsLive } from "@avazal/mail/mailbox-reconnects";
import { Outbox, OutboxLive } from "@avazal/mail/outbox";
import { OutboxConfig } from "@avazal/mail/outbox-config";
import { OutboxRepositoryLive } from "@avazal/mail/outbox-repository";
import type { ReadyMessages } from "@avazal/mail/ready-messages";
import { type SendAs, SendAsLive } from "@avazal/mail/send-as";
import { SendGuardAllow } from "@avazal/mail/send-guard";
import { TestOutboxQueue } from "@avazal/mail/test-outbox-queue";
import { AvailabilityLive } from "@avazal/scheduling/availability";
import { HoldsLive } from "@avazal/scheduling/holds";
import {
  NoCalendarTimeZone,
  PreferencesLive,
} from "@avazal/scheduling/preferences";
import { ProposalsLive } from "@avazal/scheduling/proposals";
import type { Session } from "@avazal/schema/principal";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { FetchHttpClient } from "@effect/platform";
import {
  type ConfigError,
  Duration,
  Effect,
  Layer,
  Match,
  Option,
} from "effect";
import { decodeAiJob } from "../src/domain/jobs";
import type { DraftPrompt } from "../src/domain/prompt";
import { type AiStore, AiStoreLive } from "../src/repositories/ai-store";
import { ComposeStoreLive } from "../src/repositories/compose-store";
import {
  type DraftStore,
  DraftStoreLive,
} from "../src/repositories/draft-store";
import { LabelStoreLive } from "../src/repositories/label-store";
import { AiQueue } from "../src/services/ai-queue";
import { Classifier, ClassifierLive } from "../src/services/classify";
import { makeDraftModelScripted } from "../src/services/draft-model-scripted";
import { DraftReply, DraftReplyLive } from "../src/services/draft-reply";
import {
  type DraftTrigger,
  DraftTriggerLive,
} from "../src/services/draft-trigger";
import { DraftsLive } from "../src/services/drafts";
import { InboxLive } from "../src/services/inbox";
import { makeJevMemory } from "../src/services/jev-memory";
import { OutboxSourcesLive } from "../src/services/outbox-sources-live";
import { ProposalChecksLive } from "../src/services/proposal-checks";
import { ReplySenderLive } from "../src/services/send-reply";
import { TestAiQueue } from "../src/services/test-ai-queue";

const connections = makeConnectionsMemory();

export const jev = makeJevMemory((request) =>
  Object.fromEntries(
    Object.keys(request.questions).map((key) => [
      key,
      key === "from_person" ? 0.875 : 0.75,
    ])
  )
);

export const READY_DRAFT = {
  body: "Yes, I can sign it by Friday. I will send it back at {{gap:1}}.",
  gaps: [{ id: 1, label: "send time", question: "When will you send it?" }],
};

const OFFERED_TIMES = /<times>\n([\s\S]*?)\n<\/times>/;
const BULLET = /^- /;

const offering = (prompt: DraftPrompt) => {
  const times = OFFERED_TIMES.exec(prompt.user)?.[1]
    ?.split("\n")
    .map((line) => line.replace(BULLET, ""));
  return times && { body: `Would ${times.join(" or ")} work?`, gaps: [] };
};

export const model = makeDraftModelScripted((prompt) => ({
  _tag: "Object",
  value: offering(prompt) ?? READY_DRAFT,
}));

const GmailConfigFromFake = Layer.effect(
  GmailConfig,
  Effect.map(GmailFake, (fake) => ({
    gmailApiUrl: fake.baseUrl,
    revokeUrl: fake.revokeUrl,
    pubsubTopic: "projects/test/topics/gmail-push",
    requestTimeout: Duration.seconds(30),
  }))
);

const CalendarConfigFromFake = Layer.effect(
  CalendarConfig,
  Effect.map(GmailFake, (fake) => ({
    apiUrl: fake.baseUrl,
    requestTimeout: Duration.seconds(30),
    webhookUrl: Option.none(),
  }))
);

const OutboxNow = Layer.succeed(OutboxConfig, {
  undo: Duration.zero,
  retryBase: Duration.millis(10),
  lease: Duration.minutes(2),
  maxAttempts: 8,
  recheckAfter: Duration.minutes(1),
  sweepLimit: 500,
  settleGrace: Duration.millis(200),
});

const Foundation = Layer.mergeAll(
  GmailFakeLive,
  TestJobQueue,
  TestAiQueue,
  TestOutboxQueue,
  AttachmentStoreMemory
).pipe(
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

export const pipelineHarness = <E>(
  ready: Layer.Layer<ReadyMessages, E, AiQueue | AiStore | Classifier>,
  trigger: Layer.Layer<
    DraftTrigger,
    ConfigError.ConfigError,
    AiQueue | DraftStore | SendAs
  > = DraftTriggerLive
) =>
  Layer.mergeAll(
    MailSyncLive,
    DraftReplyLive,
    ProposalChecksLive,
    DraftsLive,
    ReplySenderLive,
    InboxLive
  ).pipe(
    Layer.provideMerge(DeliveryReportsNoop),
    Layer.provideMerge(ready),
    Layer.provideMerge(ClassifierLive),
    Layer.provideMerge(trigger),
    Layer.provideMerge(SendAsLive),
    Layer.provideMerge(OutboxLive),
    Layer.provideMerge(OutboxSourcesLive),
    Layer.provideMerge(SendGuardAllow),
    Layer.provideMerge(GmailProviderLive),
    Layer.provideMerge(
      Layer.mergeAll(ProposalsLive, HoldsLive).pipe(
        Layer.provideMerge(AvailabilityLive),
        Layer.provide(GoogleCalendarLive),
        Layer.provide(CalendarConfigFromFake)
      )
    ),
    Layer.provideMerge(MailTokensLive),
    Layer.provideMerge(
      Layer.mergeAll(
        connections.layer,
        MailAccountsLive,
        MailStoreLive,
        MailJobsLive,
        MailboxReconnectsLive,
        OutboxRepositoryLive,
        OutboxNow,
        AiStoreLive,
        ContactProjectionLive,
        LabelStoreLive,
        DraftStoreLive,
        ComposeStoreLive,
        model.layer,
        GmailConfigFromFake,
        GmailQuotaLive,
        FetchHttpClient.layer,
        jev.layer,
        PreferencesLive.pipe(Layer.provide(NoCalendarTimeZone))
      )
    ),
    Layer.provideMerge(BillingOff),
    Layer.provideMerge(Foundation)
  );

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
      yield* mailboxes.applySignal(accountId, { _tag: signal }, new Date());
    }
    const token = yield* Effect.promise(async () => {
      const response = await fetch(fake.tokenUrl, {
        method: "POST",
        body: new URLSearchParams({ grant_type: "authorization_code" }),
      });
      return ((await response.json()) as { access_token: string }).access_token;
    });
    connections.control.grant(sub, token);
    const mailbox = (yield* MailProvider).mailbox(accountId, "realtime");
    yield* (yield* MailStore).initCursor(
      accountId,
      (yield* Effect.orDie(mailbox.profile())).cursor,
      new Date(0)
    );
    return { accountId, organizationId, userId };
  });

export const runWorkers = Effect.gen(function* () {
  const mailQueue = yield* JobQueue;
  const aiQueue = yield* AiQueue;
  const mailSync = yield* MailSync;
  const classifier = yield* Classifier;
  const drafts = yield* DraftReply;
  yield* Effect.forkScoped(
    mailQueue.consume((delivery) =>
      Effect.gen(function* () {
        const job = yield* decodeMailJob(delivery.body);
        if (job._tag === "HydrateMessages") {
          yield* mailSync.hydrateMessages(job.accountId, job.messageIds);
        }
        return Outcome.Done();
      })
    )
  );
  yield* Effect.forEach(Object.values(aiQueue), (lane) =>
    Effect.forkScoped(
      lane.consume((delivery) =>
        Effect.gen(function* () {
          const job = yield* decodeAiJob(delivery.body);
          yield* Match.valueTags(job, {
            Classify: (classify) => classifier.classify(classify),
            Draft: (draft) => drafts.run(draft),
          });
          return Outcome.Done();
        })
      )
    )
  );
});

export const deliverScheduled = (owner: Session) =>
  Effect.gen(function* () {
    const outbox = yield* Outbox;
    const scheduled = yield* outbox.listScheduled(owner);
    yield* Effect.forEach(scheduled, ({ id }) => outbox.deliver(id), {
      discard: true,
    });
  });
