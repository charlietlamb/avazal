import { makeConnectionsMemory } from "@avazal/auth/connections/connections";
import { BillingOff } from "@avazal/billing/ports/billing";
import { CalendarConfig } from "@avazal/calendar/services/calendar-config";
import { GoogleCalendarLive } from "@avazal/calendar/services/google-calendar";
import { ContactProjectionLive } from "@avazal/contacts/services/contact-projection";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { GmailFake, GmailFakeLive } from "@avazal/fakes/gmail/gmail-fake";
import { GmailConfig } from "@avazal/gmail/config";
import { GmailProviderLive } from "@avazal/gmail/gmail-provider";
import { GmailQuotaLive } from "@avazal/gmail/transport/quota";
import { JobQueue, Outcome } from "@avazal/jobs";
import { TestJobQueue } from "@avazal/jobs/test-job-queue";
import { decodeMailJob } from "@avazal/mail/domain/jobs";
import { DeliveryReportsNoop } from "@avazal/mail/ports/delivery-reports";
import { MailProvider } from "@avazal/mail/ports/mail-provider";
import type { ReadyMessages } from "@avazal/mail/ports/ready-messages";
import { SendGuardAllow } from "@avazal/mail/ports/send-guard";
import { MailAccountsLive } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailStore, MailStoreLive } from "@avazal/mail/repositories/mail-store";
import { OutboxRepositoryLive } from "@avazal/mail/repositories/outbox/outbox";
import { AttachmentStoreMemory } from "@avazal/mail/services/attachments/attachment-store-memory";
import { MailJobsLive } from "@avazal/mail/services/mail-jobs";
import { MailTokensLive } from "@avazal/mail/services/mailboxes/mail-tokens";
import { MailboxReconnectsLive } from "@avazal/mail/services/mailboxes/mailbox-reconnects";
import { Outbox, OutboxLive } from "@avazal/mail/services/outbox/outbox";
import { OutboxConfig } from "@avazal/mail/services/outbox/outbox-config";
import { type SendAs, SendAsLive } from "@avazal/mail/services/outbox/send-as";
import { TestOutboxQueue } from "@avazal/mail/services/outbox/test-outbox-queue";
import {
  MailSync,
  MailSyncLive,
} from "@avazal/mail/services/sync/sync-mailbox";
import { connectFakeGmailAccount } from "@avazal/mail/testing/mailboxes/fake-gmail-account";
import {
  NoCalendarTimeZone,
  PreferencesLive,
} from "@avazal/scheduling/preferences";
import { AvailabilityLive } from "@avazal/scheduling/services/availability";
import { HoldsLive } from "@avazal/scheduling/services/holds";
import { ProposalsLive } from "@avazal/scheduling/services/proposals";
import type { Session } from "@avazal/schema/principal";
import { TestDatabase } from "@avazal/testing/test-database";
import { FetchHttpClient } from "@effect/platform";
import { type ConfigError, Duration, Effect, Layer, Option } from "effect";
import type { DraftPrompt } from "../../src/domain/prompts/prompt";
import { type AiStore, AiStoreLive } from "../../src/repositories/ai-store";
import { ComposeStoreLive } from "../../src/repositories/compose/compose-store";
import {
  type DraftStore,
  DraftStoreLive,
} from "../../src/repositories/drafts/draft-store";
import { LabelStoreLive } from "../../src/repositories/labels/label-store";
import {
  type Classifier,
  ClassifierLive,
} from "../../src/services/classification/classify";
import { ReplySenderLive } from "../../src/services/compose/send-reply";
import { makeDraftModelScripted } from "../../src/services/drafts/draft-model-scripted";
import { DraftReplyLive } from "../../src/services/drafts/draft-reply";
import {
  type DraftTrigger,
  DraftTriggerLive,
} from "../../src/services/drafts/draft-trigger";
import { DraftsLive } from "../../src/services/drafts/drafts";
import { InboxLive } from "../../src/services/inbox";
import { makeJevMemory } from "../../src/services/jev/jev-memory";
import { OutboxSourcesLive } from "../../src/services/outbox/outbox-sources-live";
import { runAiJob } from "../../src/services/queue/ai-jobs";
import { AiQueue } from "../../src/services/queue/ai-queue";
import { TestAiQueue } from "../../src/services/queue/test-ai-queue";
import { ProposalChecksLive } from "../../src/services/scheduling/proposal-checks";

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
    const { accountId, organizationId, userId } =
      yield* connectFakeGmailAccount(slug, {
        grant: connections.control.grant,
        signalsAt: new Date(),
      });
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
    Effect.forkScoped(lane.consume(runAiJob))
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
