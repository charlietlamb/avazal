import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { JevHealthLive } from "@avazal/jev/jev-health";
import { AgentAskersLive } from "@avazal/ledger/agent/agent-askers";
import type { AgentTurn } from "@avazal/ledger/agent/agent-turn";
import { PublicOrigin } from "@avazal/ledger/api/sources/public-origin";
import {
  AskDeriverLive,
  AskDeriverWorkersLive,
} from "@avazal/ledger/asks/store/ask-deriver-live";
import { AskJudgeWorkersLive } from "@avazal/ledger/asks/store/ask-judge-live";
import { LedgerDataKeyStoreLive } from "@avazal/ledger/db/data-key-store-live";
import { LedgerDatabaseLive } from "@avazal/ledger/db/ledger-database";
import { ProfileContactsLive } from "@avazal/ledger/identity/match/contacts/profile-contacts";
import {
  IdentityMatcherLive,
  IdentityMatcherWorkersLive,
} from "@avazal/ledger/identity/match/identity-matcher";
import { PhotoReaderLive } from "@avazal/ledger/identity/match/photo-reader";
import {
  InboxDmsLive,
  InboxDmsWorkersLive,
} from "@avazal/ledger/inbox/store/inbox-dms-live";
import { InboxSettingsLive } from "@avazal/ledger/inbox/store/inbox-settings-live";
import { InboxStoreLive } from "@avazal/ledger/inbox/store/inbox-store-live";
import { IntakeLimitsLive } from "@avazal/ledger/intake/intake-limits";
import {
  IntakeLive,
  IntakeWorkersLive,
} from "@avazal/ledger/intake/intake-live";
import { ExtractLinksLive } from "@avazal/ledger/links/jobs/store/extract-links-live";
import {
  LinkJobsLive,
  LinkJobsWorkersLive,
} from "@avazal/ledger/links/jobs/store/link-jobs-live";
import {
  LinkMarkerLive,
  LinkMarkerWorkersLive,
} from "@avazal/ledger/links/jobs/store/link-marker-live";
import { LinkJudgeLive } from "@avazal/ledger/links/judge/link-judge-live";
import { LinkModelLive } from "@avazal/ledger/links/model/link-model-live";
import { LinkStoreLive } from "@avazal/ledger/links/store/link-store-live";
import { SentLogLive } from "@avazal/ledger/sent/store/sent-log-live";
import {
  GmailSyncLive,
  GmailSyncWorkersLive,
} from "@avazal/ledger/sources/gmail/gmail-sync";
import { SlackConnectionsLive } from "@avazal/ledger/sources/slack/store/slack-connections";
import { EventStoreLive } from "@avazal/ledger/store/event-store-live";
import { KeyStoreLive } from "@avazal/ledger/store/keys/key-store-live";
import { JevMeterLive } from "@avazal/ledger/store/usage/jev-meter-live";
import { UsageStoreLive } from "@avazal/ledger/store/usage/usage-store-live";
import { TriggerPostInLive } from "@avazal/ledger/triggers/post-in";
import { SemanticTriggerLive } from "@avazal/ledger/triggers/semantic-trigger-live";
import { FireDispatchLive } from "@avazal/ledger/triggers/store/fire-dispatch-live";
import { TriggerMatcherLive } from "@avazal/ledger/triggers/store/trigger-matcher-live";
import { TriggerStoreLive } from "@avazal/ledger/triggers/store/trigger-store-live";
import { TriggerWorkersLive } from "@avazal/ledger/triggers/store/trigger-workers";
import {
  WorkDeriverLive,
  WorkDeriverWorkersLive,
} from "@avazal/ledger/work/store/work-deriver-live";
import { Effect, Layer } from "effect";
import { AgentTurnLive, EveLive } from "./agent/eve";
import { AuthDatabaseLive } from "./auth/auth-database";
import { CallersLive } from "./auth/callers";
import { LedgerAuthLive } from "./auth/ledger-auth";
import { LedgerGrantsLive } from "./auth/ledger-grants";
import {
  LedgerAccountsConfigLive,
  LedgerApiConfig,
  LedgerApiConfigLive,
} from "./config";
import { DirectoryLive } from "./directory-live";
import { SlackApiHttpLive, SlackAppLive, SlackSenderLive } from "./slack-live";

const ledgerAuthLayer = <R, E, RIn>(database: Layer.Layer<R, E, RIn>) =>
  Layer.mergeAll(LedgerAuthLive, LedgerGrantsLive).pipe(
    Layer.provideMerge(LedgerAccountsConfigLive),
    Layer.provideMerge(AuthDatabaseLive),
    Layer.provideMerge(LedgerApiConfigLive),
    Layer.provide(database)
  );

const PublicOriginLive = Layer.effect(
  PublicOrigin,
  Effect.map(LedgerApiConfig, (config) => config.apiUrl)
);

export const triggerPostInLayer = <E, R>(agent: Layer.Layer<AgentTurn, E, R>) =>
  TriggerPostInLive.pipe(
    Layer.provide(Layer.mergeAll(agent, JevMeterLive, SlackSenderLive))
  );

const storesLayer = <E, R>(
  crypto: Layer.Layer<Layer.Layer.Success<typeof CryptoLive>, E, R>
) =>
  Layer.mergeAll(
    IntakeLive,
    LinkStoreLive,
    InboxStoreLive,
    InboxSettingsLive.pipe(Layer.provide(JevMeterLive)),
    KeyStoreLive,
    UsageStoreLive,
    LinkMarkerLive.pipe(
      Layer.provideMerge(
        LinkJobsLive.pipe(
          Layer.provide(
            ExtractLinksLive.pipe(
              Layer.provide(LinkJudgeLive.pipe(Layer.provide(JevMeterLive))),
              Layer.provideMerge(
                Layer.mergeAll(LinkModelLive, IntakeLimitsLive)
              )
            )
          )
        )
      )
    ),
    WorkDeriverLive.pipe(Layer.provide(LinkModelLive)),
    AskDeriverLive,
    TriggerMatcherLive,
    TriggerStoreLive.pipe(
      Layer.provide(
        Layer.mergeAll(
          SlackSenderLive,
          SemanticTriggerLive.pipe(Layer.provide(JevMeterLive))
        )
      )
    )
  ).pipe(
    Layer.provideMerge(EventStoreLive),
    Layer.provideMerge(JevHealthLive),
    Layer.provideMerge(crypto),
    Layer.provide(LedgerDataKeyStoreLive),
    Layer.provideMerge(LedgerDatabaseLive)
  );

export const ledgerCoreLayer = <R, E, RIn, CE, CR>(
  database: Layer.Layer<R, E, RIn>,
  crypto: Layer.Layer<Layer.Layer.Success<typeof CryptoLive>, CE, CR>
) =>
  Layer.mergeAll(CallersLive, PublicOriginLive).pipe(
    Layer.provideMerge(AgentAskersLive),
    Layer.provideMerge(
      storesLayer(crypto).pipe(Layer.provideMerge(DirectoryLive))
    ),
    Layer.provideMerge(ledgerAuthLayer(database)),
    Layer.provide(database)
  );

export const ledgerApiLayer = <R, E, RIn, CE, CR>(
  database: Layer.Layer<R, E, RIn>,
  crypto: Layer.Layer<Layer.Layer.Success<typeof CryptoLive>, CE, CR>
) =>
  Layer.mergeAll(
    AskDeriverWorkersLive,
    AskJudgeWorkersLive.pipe(
      Layer.provide(Layer.mergeAll(JevMeterLive, IntakeLimitsLive))
    ),
    GmailSyncWorkersLive.pipe(Layer.provideMerge(GmailSyncLive)),
    IntakeWorkersLive,
    LinkJobsWorkersLive,
    LinkMarkerWorkersLive,
    TriggerWorkersLive.pipe(
      Layer.provide(
        FireDispatchLive.pipe(
          Layer.provide(
            Layer.mergeAll(
              AgentTurnLive,
              JevMeterLive,
              SlackSenderLive,
              IntakeLimitsLive,
              SemanticTriggerLive.pipe(Layer.provide(JevMeterLive))
            )
          )
        )
      )
    ),
    InboxDmsWorkersLive.pipe(
      Layer.provide(
        InboxDmsLive.pipe(
          Layer.provide(
            Layer.mergeAll(AgentTurnLive, JevMeterLive, SlackSenderLive)
          )
        )
      )
    ),
    IdentityMatcherWorkersLive.pipe(
      Layer.provide(IdentityMatcherLive),
      Layer.provide(Layer.merge(ProfileContactsLive, PhotoReaderLive)),
      Layer.provideMerge(SlackAppLive)
    ),
    WorkDeriverWorkersLive
  ).pipe(
    Layer.provideMerge(triggerPostInLayer(AgentTurnLive)),
    Layer.provideMerge(
      EveLive.pipe(
        Layer.provide(
          Layer.mergeAll(SlackConnectionsLive, SlackApiHttpLive, SentLogLive)
        )
      )
    ),
    Layer.provideMerge(ledgerCoreLayer(database, crypto)),
    Layer.provide(database)
  );

export const LedgerApiLive = ledgerApiLayer(
  Layer.merge(DatabaseConfigLive, DatabaseActivityLive),
  CryptoLive
);
