import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { KeyRotation } from "@avazal/crypto/rotation/key-rotation";
import { chatScope } from "@avazal/crypto/scopes/scope";
import { sealedRegistry } from "@avazal/crypto/sealing/sealed-registry";
import { Database } from "@avazal/db/client";
import { restoreDrill } from "@avazal/db/keys/restore-drill";
import { WorkspaceKeyRotationLive } from "@avazal/db/keys/workspace-key-rotation-live";
import { seedMember } from "@avazal/db/testing/fixtures";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import {
  Clock,
  Duration,
  Effect,
  Layer,
  Option,
  TestClock,
  TestContext,
} from "effect";
import { searchPlan } from "../../src/domain/search/search-plan";
import { ChatAccounts } from "../../src/repositories/accounts/chat-accounts";
import {
  ChatDeletion,
  ChatDeletionLive,
} from "../../src/repositories/accounts/chat-deletion";
import { ChatLookups } from "../../src/repositories/chat-lookups";
import { ChatReads } from "../../src/repositories/chat-reads";
import { ChatDirectory } from "../../src/repositories/members/chat-directory";
import { ChatSealedTables } from "../../src/repositories/sealing/sealed-registry";
import {
  ChatTestLive,
  conversation,
  joined,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "../chat-fixtures";

const Live = Layer.mergeAll(
  WorkspaceKeyRotationLive(sealedRegistry(ChatSealedTables)),
  ChatDeletionLive
).pipe(Layer.provideMerge(ChatTestLive));

const ENG = x("C0ENG");
const MESSAGES = 520;

const corpus = [
  conversation(ENG, { name: "engineering" }),
  joined(ENG),
  ...Array.from({ length: MESSAGES }, (_, index) =>
    upsert(
      message(
        String(1000 + index),
        index % 7 === 0
          ? `harbor budget review ${index}`
          : `harbor status update ${index}`
      ),
      ENG
    )
  ),
];

const searching = (owner: Session, workspaceId: ChatWorkspaceId) =>
  Effect.gen(function* () {
    const viewer = Option.getOrThrow(
      yield* (yield* ChatLookups).workspaceViewer(owner, workspaceId)
    );
    const directory = yield* ChatDirectory;
    return (q: string) =>
      directory
        .search(
          viewer,
          searchPlan({
            workspaceId,
            q,
            type: "messages",
            threads: false,
            sort: "newest",
            limit: 20,
          })
        )
        .pipe(
          Effect.map((page) => ({
            ids: page.messages.map((hit) => hit.id),
            count: page.counts.messages,
          }))
        );
  });

const rowsOnKey = (workspaceId: ChatWorkspaceId, keyId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute<{ count: number }>(
        sql`SELECT count(*)::int AS count FROM chat_messages WHERE workspace_id = ${workspaceId} AND substring(content from 2 for 16) = decode(${keyId.replaceAll("-", "")}, 'hex')`
      )
    )
  ).pipe(Effect.map((result) => result.rows[0]?.count ?? -1));

const dataKeys = (workspaceId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute<{ id: string; retired: boolean; destroyed: boolean }>(
        sql`SELECT id, retired_at IS NOT NULL AS retired, destroyed_at IS NOT NULL AS destroyed FROM data_keys WHERE scope = ${chatScope(workspaceId)} ORDER BY version`
      )
    )
  ).pipe(Effect.map((result) => result.rows));

const atTime = <A, E, R>(millis: number, effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(millis);
    return yield* effect;
  }).pipe(Effect.provide(TestContext.TestContext));

it.layer(Live, 120_000)("chat key lifecycle", (it) => {
  it.effect(
    "rotation reseals in batches, search holds mid-rotation, and the old key is destroyed only after other caches expire",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId, accountId, apply } =
          yield* setUpWorkspace("rotate");
        yield* apply(corpus);
        const search = yield* searching(owner, workspaceId);
        const before = {
          words: yield* search("harbor budget"),
          prefix: yield* search("budg*"),
          phrase: yield* search('"status update 13"'),
        };
        const rotation = yield* KeyRotation;
        const ticket = yield* rotation.start(chatScope(workspaceId));
        const current = (yield* (yield* Keyring).forScope(
          chatScope(workspaceId)
        )).current.id;

        const firstBatch = yield* rotation.step(ticket, 200);
        const midway = {
          oldKey: yield* rowsOnKey(workspaceId, ticket.keyId),
          newKey: yield* rowsOnKey(workspaceId, current),
          words: yield* search("harbor budget"),
          prefix: yield* search("budg*"),
          phrase: yield* search('"status update 13"'),
        };

        let step = yield* rotation.step(ticket, 200);
        while (step._tag === "Resealed") {
          step = yield* rotation.step(ticket, 200);
        }
        const retiredAt = yield* Clock.currentTimeMillis;
        const tooEarly = yield* atTime(
          retiredAt + Duration.toMillis(Duration.minutes(10)),
          rotation.step(ticket, 200)
        );
        const keysBeforeDrain = yield* dataKeys(workspaceId);
        const drained = yield* atTime(
          retiredAt + Duration.toMillis(Duration.minutes(31)),
          rotation.step(ticket, 200)
        );
        const again = yield* rotation.step(ticket, 200);

        const after = {
          words: yield* search("harbor budget"),
          prefix: yield* search("budg*"),
          phrase: yield* search('"status update 13"'),
        };
        const ids = yield* (yield* ChatLookups).conversationIds(accountId, [
          ENG,
        ]);
        const page = Option.getOrThrow(
          yield* (yield* ChatReads).messages(
            owner,
            Option.getOrThrow(Option.fromNullable(ids.get(ENG))),
            {}
          )
        );

        expect({
          firstBatch,
          midway: {
            oldKey: midway.oldKey,
            newKey: midway.newKey,
            sameSearch:
              JSON.stringify([midway.words, midway.prefix, midway.phrase]) ===
              JSON.stringify([before.words, before.prefix, before.phrase]),
          },
          lastStep: step._tag,
          tooEarly: tooEarly._tag,
          keysBeforeDrain: keysBeforeDrain.map((key) => [
            key.retired,
            key.destroyed,
          ]),
          drained,
          again,
          keysAfter: (yield* dataKeys(workspaceId)).map((key) => [
            key.retired,
            key.destroyed,
          ]),
          onOldKey: yield* rowsOnKey(workspaceId, ticket.keyId),
          onNewKey: yield* rowsOnKey(workspaceId, current),
          sameSearch: JSON.stringify(after) === JSON.stringify(before),
          budgetHits: before.words.count,
          firstPage: page.messages.length > 0,
        }).toEqual({
          firstBatch: { _tag: "Resealed", rows: 200 },
          midway: {
            oldKey: MESSAGES - 200,
            newKey: 200,
            sameSearch: true,
          },
          lastStep: "Waiting",
          tooEarly: "Waiting",
          keysBeforeDrain: [
            [true, false],
            [false, false],
          ],
          drained: { _tag: "Finished", outcome: "destroyed" },
          again: { _tag: "Finished", outcome: "destroyed" },
          keysAfter: [
            [true, true],
            [false, false],
          ],
          onOldKey: 0,
          onNewKey: MESSAGES,
          sameSearch: true,
          budgetHits: 75,
          firstPage: true,
        });
      })
  );

  it.effect(
    "the last account leaving a workspace destroys its key, and a new connection gets a fresh one",
    () =>
      Effect.gen(function* () {
        const { owner, workspaceId, accountId, apply } =
          yield* setUpWorkspace("shred");
        yield* apply(corpus.slice(0, 5));
        const accounts = yield* ChatAccounts;
        const member = yield* seedMember(
          owner.organizationId,
          "shred-colleague"
        );
        const colleague = yield* accounts.upsertAccount({
          workspaceId,
          organizationId: owner.organizationId,
          userId: member.userId,
          authAccountId: null,
          memberExternalId: x("U0COLLEAGUE"),
          scope: null,
        });
        const keyring = yield* Keyring;
        const scope = chatScope(workspaceId);
        const sealedBefore = (yield* keyring.forScope(scope)).current.id;
        const deletion = yield* ChatDeletion;

        yield* deletion.revokeAccount(accountId);
        const afterFirst = yield* dataKeys(workspaceId);
        yield* deletion.revokeAccount(colleague);
        const afterLast = yield* dataKeys(workspaceId);
        const reload = yield* Effect.either(keyring.forScope(scope));

        const reconnected = yield* setUpWorkspace("shred-again");
        const fresh = yield* keyring.forScope(
          chatScope(reconnected.workspaceId)
        );

        expect({
          afterFirst: afterFirst.map((key) => key.destroyed),
          afterLast: afterLast.map((key) => [key.id, key.destroyed]),
          reload: reload._tag === "Left" ? reload.left._tag : "loaded",
          freshKey: fresh.current.id !== sealedBefore,
        }).toEqual({
          afterFirst: [false],
          afterLast: [[sealedBefore, true]],
          reload: "KeyDestroyed",
          freshKey: true,
        });
      })
  );

  it.effect("deleting a workspace destroys its key", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUpWorkspace("delete");
      yield* apply(corpus.slice(0, 3));
      yield* (yield* ChatDeletion).deleteWorkspace(workspaceId);
      expect(
        (yield* dataKeys(workspaceId)).map((key) => key.destroyed)
      ).toEqual([true]);
    })
  );

  it.effect(
    "the restore drill opens every sealed table, counts destroyed scopes and fails on tampered values",
    () =>
      Effect.gen(function* () {
        const kept = yield* setUpWorkspace("drill-kept");
        yield* kept.apply(corpus.slice(0, 5));
        const shredded = yield* setUpWorkspace("drill-shredded");
        yield* shredded.apply(corpus.slice(0, 5));
        yield* (yield* Keyring).destroy(chatScope(shredded.workspaceId));
        const db = yield* Database;
        yield* Effect.promise(() =>
          db.execute(
            sql`UPDATE chat_messages SET content = set_byte(content, 39, get_byte(content, 39) # 255) WHERE workspace_id = ${kept.workspaceId} AND external_id = '1001'`
          )
        );

        const report = yield* restoreDrill(sealedRegistry(ChatSealedTables));

        expect({
          failures: report.failures,
          messagesOpened: (report.tables.chat_messages?.opened ?? 0) > 0,
          messagesDestroyed: report.tables.chat_messages?.destroyed,
          conversationsDestroyed: report.tables.chat_conversations?.destroyed,
          scopesDestroyed: report.scopesDestroyed > 0,
        }).toEqual({
          failures: [`chat_messages.content in ${chatScope(kept.workspaceId)}`],
          messagesOpened: true,
          messagesDestroyed: 6,
          conversationsDestroyed: 2,
          scopesDestroyed: true,
        });
      })
  );
});
