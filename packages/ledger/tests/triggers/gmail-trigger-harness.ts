import { fileURLToPath } from "node:url";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import { TestDatabaseConfig } from "@avazal/testing/test-database-config";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Clock, ConfigProvider, Context, Effect, Layer, Ref } from "effect";
import { AgentTurn } from "../../src/agent/agent-turn";
import {
  LedgerDatabase,
  LedgerDatabaseLive,
} from "../../src/db/ledger-database";
import { LedgerMigrated } from "../../src/db/ledger-migrated";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import { GmailFeed, GmailFeedNone } from "../../src/sources/gmail/gmail-feed";
import { EventStoreLive } from "../../src/store/event-store-live";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import type { GmailBoundary } from "../../src/triggers/gmail-arm";
import { SemanticTrigger } from "../../src/triggers/semantic-trigger";
import { SlackSender } from "../../src/triggers/slack-sender";
import { FireDispatchLive } from "../../src/triggers/store/fire-dispatch-live";
import { TriggerMatcherLive } from "../../src/triggers/store/trigger-matcher-live";
import { TriggerStoreLive } from "../../src/triggers/store/trigger-store-live";
import { boundaryRows } from "./gmail-trigger-fixture";

const WorkspaceMigrated = Layer.effectDiscard(
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.promise(() =>
      migrate(db, {
        migrationsFolder: fileURLToPath(
          new URL("../../../db/drizzle", import.meta.url)
        ),
      })
    )
  )
);

const databases = LedgerMigrated.pipe(
  Layer.provideMerge(WorkspaceMigrated),
  Layer.provideMerge(LedgerDatabaseLive),
  Layer.provideMerge(TestDatabaseConfig)
);

const noExternalCalls = () =>
  Effect.dieMessage("A Gmail trigger must not call an external service");

type Probe = (
  boundary: GmailBoundary
) => Effect.Effect<GmailBoundary | undefined>;

export class GrantProbes extends Context.Tag("tests/GmailGrantProbes")<
  GrantProbes,
  {
    readonly set: (orgId: string, probe: Probe) => Effect.Effect<void>;
    readonly respond: (
      orgId: string,
      boundary: GmailBoundary
    ) => Effect.Effect<GmailBoundary | undefined>;
  }
>() {}

const grantProbes = Layer.effect(
  GrantProbes,
  Effect.map(Ref.make(new Map<string, Probe>()), (probes) => ({
    set: (orgId, probe) =>
      Ref.update(probes, (current) => new Map(current).set(orgId, probe)),
    respond: (orgId, boundary) =>
      Effect.flatMap(
        Ref.get(probes),
        (current) => current.get(orgId)?.(boundary) ?? Effect.succeed(boundary)
      ),
  }))
);

const gmailFeed = Layer.effect(
  GmailFeed,
  Effect.gen(function* () {
    const off = yield* GmailFeed;
    const db = yield* LedgerDatabase;
    const probes = yield* GrantProbes;
    return {
      ...off,
      arm: ({ orgId, userId, mailboxId }) =>
        Effect.gen(function* () {
          const [row] = yield* boundaryRows(orgId, userId, mailboxId);
          if (row !== undefined) {
            return yield* probes.respond(orgId, {
              userId,
              mailboxId,
              email: row.email,
              oauthId: row.oauth_id,
              grantGeneration: row.generation,
              credentialVersion: row.version,
              historyId: row.history,
              notBefore: new Date(yield* Clock.currentTimeMillis).toISOString(),
            });
          }
        }).pipe(Effect.provideService(LedgerDatabase, db)),
    };
  })
).pipe(Layer.provide(GmailFeedNone));

export const gmailTriggerLayerWith = (
  turn = Layer.succeed(AgentTurn, { run: noExternalCalls }),
  sender = Layer.succeed(SlackSender, {
    channels: noExternalCalls,
    permalink: noExternalCalls,
    send: noExternalCalls,
    visible: noExternalCalls,
    zone: noExternalCalls,
  })
) =>
  Layer.mergeAll(TriggerStoreLive, TriggerMatcherLive, FireDispatchLive).pipe(
    Layer.provide(
      Layer.mergeAll(
        JevMeterLive,
        IntakeLimitsLive,
        sender,
        turn,
        Layer.succeed(SemanticTrigger, {
          available: true,
          evaluate: noExternalCalls,
        })
      )
    ),
    Layer.provideMerge(gmailFeed),
    Layer.provideMerge(grantProbes),
    Layer.provideMerge(EventStoreLive),
    Layer.provideMerge(CryptoMemoryLive),
    Layer.provideMerge(databases),
    Layer.provide(
      Layer.setConfigProvider(
        ConfigProvider.fromMap(
          new Map([
            ["LEDGER_EVENT_TRIGGERS", "true"],
            ["LEDGER_CURSOR_KEY", "test-cursor-key"],
          ])
        ).pipe(ConfigProvider.orElse(() => ConfigProvider.fromEnv()))
      )
    )
  );

export const gmailTriggerLayer = gmailTriggerLayerWith();
