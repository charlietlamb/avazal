import { expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Deferred, Effect, Fiber, Layer, Ref } from "effect";
import type { ChatChange } from "../../src/domain/changes";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "../../src/repositories/accounts/chat-accounts";
import { ChatStore, ChatStoreLive } from "../../src/repositories/chat-store";

class SealGate extends Effect.Service<SealGate>()("test/SealGate", {
  effect: Effect.gen(function* () {
    return {
      armed: yield* Ref.make(false),
      reached: yield* Deferred.make<void>(),
      release: yield* Deferred.make<void>(),
    };
  }),
}) {}

const GatedSealedTables = Layer.effect(
  SealedTables,
  Effect.gen(function* () {
    const sealed = yield* SealedTables;
    const gate = yield* SealGate;
    const pause = Effect.gen(function* () {
      if (yield* Ref.getAndSet(gate.armed, false)) {
        yield* Deferred.succeed(gate.reached, undefined);
        yield* Deferred.await(gate.release);
      }
    });
    return {
      ...sealed,
      seal: (table, rows) => Effect.zipRight(pause, sealed.seal(table, rows)),
    };
  })
);

const Live = Layer.mergeAll(ChatStoreLive, ChatAccountsLive).pipe(
  Layer.provideMerge(GatedSealedTables),
  Layer.provideMerge(SealGate.Default),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const x = (value: string) => ExternalId.make(value);

const channel = (externalId: ExternalId, name: string): ChatChange => ({
  _tag: "ConversationUpserted",
  conversation: {
    externalId,
    kind: "channel",
    name,
    topic: null,
    purpose: null,
    dmMemberId: null,
    shared: "none",
    archived: false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
  },
});

it.layer(Live)("chat store workspace lock", (it) => {
  it.effect(
    "a foreign key check on the workspace does not wait for an open apply",
    () =>
      Effect.gen(function* () {
        const owner = yield* seedOrganization("workspace-lock");
        const workspaceId = yield* (yield* ChatAccounts).upsertWorkspace({
          organizationId: owner.organizationId,
          provider: "sandbox",
          externalId: x("T0LOCK"),
          name: "lock",
          domain: null,
          iconUrl: null,
          ownAppId: null,
          plan: null,
          status: "live",
        });
        const store = yield* ChatStore;
        yield* store.apply(workspaceId, [channel(x("C0LOCK"), "general")]);
        const gate = yield* SealGate;
        yield* Ref.set(gate.armed, true);
        const applying = yield* Effect.fork(
          store.apply(workspaceId, [channel(x("C0LOCK"), "renamed")])
        );
        yield* Deferred.await(gate.reached);
        const db = yield* Database;
        const checked = yield* Effect.promise(() =>
          db
            .transaction(async (tx) => {
              await tx.execute(sql`SET LOCAL lock_timeout = '2s'`);
              await tx.execute(
                sql`SELECT 1 FROM chat_workspaces WHERE id = ${workspaceId} AND organization_id = ${owner.organizationId} FOR KEY SHARE`
              );
              return "checked";
            })
            .catch((error: unknown) => String(error))
        );
        yield* Deferred.succeed(gate.release, undefined);
        yield* Fiber.join(applying);
        expect(checked).toBe("checked");
      })
  );
});
