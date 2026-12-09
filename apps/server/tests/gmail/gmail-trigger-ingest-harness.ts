import { ConnectionsLive } from "@avazal/auth/connections/connections";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import { GmailFake, GmailFakeLive } from "@avazal/fakes/gmail/gmail-fake";
import { GmailConfig } from "@avazal/gmail/config";
import { GmailProviderLive } from "@avazal/gmail/gmail-provider";
import { GmailQuotaLive } from "@avazal/gmail/transport/quota";
import { AgentTurn } from "@avazal/ledger/agent/agent-turn";
import { LedgerDatabaseLive } from "@avazal/ledger/db/ledger-database";
import { LedgerMigrated } from "@avazal/ledger/db/ledger-migrated";
import { IntakeLive } from "@avazal/ledger/intake/intake-live";
import { GmailSyncLive } from "@avazal/ledger/sources/gmail/gmail-sync";
import { EventStoreLive } from "@avazal/ledger/store/event-store-live";
import { JevMeterLive } from "@avazal/ledger/store/usage/jev-meter-live";
import { SlackSender } from "@avazal/ledger/triggers/slack-sender";
import { FireDispatchLive } from "@avazal/ledger/triggers/store/fire-dispatch-live";
import { TriggerMatcherLive } from "@avazal/ledger/triggers/store/trigger-matcher-live";
import { TriggerStoreLive } from "@avazal/ledger/triggers/store/trigger-store-live";
import { TriggerWorkersLive } from "@avazal/ledger/triggers/store/trigger-workers";
import type { MailJob } from "@avazal/mail/domain/jobs";
import { ReadyMessagesNoop } from "@avazal/mail/ports/ready-messages";
import { MailAccountsLive } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailStoreLive } from "@avazal/mail/repositories/mail-store";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import { MailTokensLive } from "@avazal/mail/services/mailboxes/mail-tokens";
import { MailSyncLive } from "@avazal/mail/services/sync/sync-mailbox";
import { FetchHttpClient } from "@effect/platform";
import {
  ConfigProvider,
  Context,
  Duration,
  Effect,
  Layer,
  Queue,
  Redacted,
} from "effect";
import { authHarness } from "../../../../packages/auth/tests/auth-test-layer";
import { SemanticTrigger } from "../../../../packages/ledger/src/triggers/semantic-trigger";
import { AuthDatabaseLive } from "../../../ledger-api/src/auth/auth-database";
import { DirectoryLive } from "../../../ledger-api/src/directory-live";
import { LedgerGmailFeedLive } from "../../src/adapters/ledger-gmail-feed";

export class EnqueuedMailJobs extends Context.Tag("tests/EnqueuedMailJobs")<
  EnqueuedMailJobs,
  Queue.Queue<MailJob>
>() {}

const Jobs = Layer.scopedContext(
  Effect.gen(function* () {
    const queue = yield* Effect.acquireRelease(
      Queue.unbounded<MailJob>(),
      Queue.shutdown
    );
    return Context.make(EnqueuedMailJobs, queue).pipe(
      Context.add(MailJobs, { enqueue: (job) => Queue.offer(queue, job) })
    );
  })
);

const AuthAndGmailConfig = Layer.unwrapEffect(
  Effect.map(GmailFake, (fake) =>
    Layer.merge(
      authHarness({
        passwordSignIn: false,
        gmail: {
          clientId: "gmail-ingest-test",
          clientSecret: Redacted.make("gmail-ingest-test"),
          authorizationUrl: `${fake.baseUrl}/o/oauth2/v2/auth`,
          tokenUrl: fake.tokenUrl,
          userInfoUrl: `${fake.baseUrl}/userinfo`,
        },
      }),
      Layer.succeed(GmailConfig, {
        gmailApiUrl: fake.baseUrl,
        revokeUrl: fake.revokeUrl,
        pubsubTopic: "projects/test/topics/gmail",
        requestTimeout: Duration.seconds(5),
      })
    )
  )
);

const Workspace = Layer.mergeAll(MailSyncLive, LedgerGmailFeedLive).pipe(
  Layer.provideMerge(GmailProviderLive),
  Layer.provide(MailTokensLive),
  Layer.provide(ConnectionsLive),
  Layer.provideMerge(Layer.mergeAll(MailAccountsLive, MailStoreLive)),
  Layer.provide(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(
    Layer.mergeAll(
      Jobs,
      ReadyMessagesNoop,
      GmailQuotaLive,
      FetchHttpClient.layer
    )
  )
);

const noExternalCalls = () =>
  Effect.dieMessage(
    "Gmail in-app settlement must not call an external service"
  );

export const GmailTriggerIngestHarness = Layer.mergeAll(
  GmailSyncLive,
  TriggerStoreLive,
  TriggerMatcherLive,
  FireDispatchLive
).pipe(
  Layer.provideMerge(IntakeLive),
  Layer.provide(
    Layer.mergeAll(
      DirectoryLive.pipe(Layer.provide(AuthDatabaseLive)),
      JevMeterLive,
      Layer.succeed(AgentTurn, { run: noExternalCalls }),
      Layer.succeed(SemanticTrigger, {
        available: false,
        evaluate: noExternalCalls,
      }),
      Layer.succeed(SlackSender, {
        channels: noExternalCalls,
        permalink: noExternalCalls,
        send: noExternalCalls,
        zone: noExternalCalls,
      })
    )
  ),
  Layer.provideMerge(EventStoreLive),
  Layer.provide(CryptoMemoryLive),
  Layer.provideMerge(
    LedgerMigrated.pipe(Layer.provideMerge(LedgerDatabaseLive))
  ),
  Layer.provideMerge(Workspace),
  Layer.provideMerge(AuthAndGmailConfig),
  Layer.provideMerge(GmailFakeLive),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([
          ["LEDGER_EVENT_TRIGGERS", "true"],
          ["LEDGER_CURSOR_KEY", "gmail-ingest-test"],
        ])
      ).pipe(ConfigProvider.orElse(() => ConfigProvider.fromEnv()))
    )
  )
);

export const GmailTriggerBackgroundWorkers = TriggerWorkersLive.pipe(
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(new Map([["LEDGER_TRIGGERS", "true"]]))
    )
  )
);
