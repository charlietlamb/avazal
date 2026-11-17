import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { chatScope, mailScope, orgScope } from "@avazal/crypto/scopes/scope";
import { Database } from "@avazal/db/client";
import { dataKey, mailAccount, schema } from "@avazal/db/schema";
import { DocumentContentStore } from "@avazal/documents/repositories/content-store";
import { AttachmentStore } from "@avazal/mail/services/attachments/attachment-store";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Effect, Option, TestClock } from "effect";
import type { KeyJob } from "../../src/keys/jobs";
import { KeyLifecycle } from "../../src/keys/key-lifecycle";
import { SealedTablesRegistry } from "../../src/keys/repositories/sealed-registry";
import { START, seedPurgeData } from "./purge-fixtures";
import { PurgeHarness, queued } from "./purge-harness";

it.live(PurgeHarness, 120_000)("scope purge", (it) => {
  it.effect(
    "purges destroyed scopes and blobs, preserving live, recent and re-keyed data",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(START.getTime());
        const destroyed = yield* seedPurgeData("destroyed");
        const live = yield* seedPurgeData("live");
        const rekeyed = yield* seedPurgeData("rekeyed");
        const recent = yield* seedPurgeData("recent");
        const keys = yield* Keyring;
        const jobs = yield* KeyLifecycle;
        const db = yield* Database;
        const attachments = yield* AttachmentStore;
        const documents = yield* DocumentContentStore;
        const scopes = (data: typeof destroyed) => [
          mailScope(data.mailId),
          chatScope(data.workspaceId),
          orgScope(data.organizationId),
        ];
        for (const data of [destroyed, live, rekeyed, recent]) {
          yield* Effect.forEach(scopes(data), keys.create);
        }
        const file = {
          filename: "file.txt",
          contentType: "text/plain",
          bytes: new TextEncoder().encode("private"),
        };
        const oldAttachment = yield* attachments.put(destroyed, file);
        const liveAttachment = yield* attachments.put(live, file);
        const oldDocument = `org/${destroyed.organizationId}/documents/doc/revisions/one/body.enc`;
        const liveDocument = `org/${live.organizationId}/documents/doc/revisions/one/body.enc`;
        yield* documents.put(destroyed.organizationId, oldDocument, "private");
        yield* documents.put(live.organizationId, liveDocument, "live");
        yield* Effect.forEach(scopes(destroyed), keys.destroy);
        yield* keys.destroy(mailScope(rekeyed.mailId));
        yield* keys.create(mailScope(rekeyed.mailId));
        yield* TestClock.adjust("21 days");
        yield* keys.destroy(mailScope(recent.mailId));
        yield* TestClock.adjust("10 days");
        yield* Effect.promise(async () => {
          for (const expired of [true, false]) {
            const expiresAt = new Date(
              START.getTime() + (expired ? 1 : 60) * 86_400_000
            );
            await db.insert(schema.verification).values({
              id: `verification_${expired}`,
              identifier: "test",
              value: "test",
              expiresAt,
            });
            await db.insert(schema.session).values({
              id: `session_${expired}`,
              token: `token_${expired}`,
              userId: live.userId,
              expiresAt,
              createdAt: START,
              updatedAt: START,
            });
            await db.insert(schema.apikey).values({
              id: `key_${expired}`,
              key: `secret_${expired}`,
              referenceId: live.userId,
              metadata: JSON.stringify({
                organizationId: live.organizationId,
                sessionId: `session_${expired}`,
              }),
              createdAt: START,
              updatedAt: START,
            });
          }
        });
        queued.length = 0;
        expect(yield* jobs.handle({ _tag: "PurgeDestroyedScopes" })).toEqual({
          _tag: "Done",
        });
        expect(
          queued.map((entry) => JSON.parse(entry.body).scope).sort()
        ).toEqual(scopes(destroyed).sort());
        for (const envelope of queued) {
          const job = JSON.parse(envelope.body) as KeyJob;
          expect(envelope.groupId).toBe(
            `keys:${"scope" in job ? job.scope : ""}`
          );
          expect(yield* jobs.handle(job)).toEqual({ _tag: "Done" });
        }
        for (const data of [rekeyed, recent]) {
          expect(
            yield* jobs.handle({
              _tag: "PurgeScope",
              scope: mailScope(data.mailId),
            })
          ).toEqual({ _tag: "Done" });
        }
        yield* Effect.promise(async () => {
          for (const spec of SealedTablesRegistry.tables) {
            const rows = await db.execute(
              sql`select count(*)::int as count from ${spec.table} where organization_id = ${destroyed.organizationId}`
            );
            expect(rows.rows[0]?.count).toBe(0);
            const kept = await db.execute(
              sql`select count(*)::int as count from ${spec.table} where organization_id = ${live.organizationId}`
            );
            expect(kept.rows[0]?.count).toBeGreaterThan(0);
          }
          const metadata = await db.select().from(dataKey);
          expect(
            metadata
              .filter((row) =>
                scopes(destroyed).includes(
                  row.scope as ReturnType<typeof mailScope>
                )
              )
              .every((row) => row.purgedAt !== null)
          ).toBe(true);
          expect(
            metadata
              .filter(
                (row) =>
                  !scopes(destroyed).includes(
                    row.scope as ReturnType<typeof mailScope>
                  )
              )
              .every((row) => row.purgedAt === null)
          ).toBe(true);
          expect(
            (
              await db
                .select()
                .from(mailAccount)
                .where(eq(mailAccount.id, destroyed.mailId))
            ).length
          ).toBe(0);
          expect(
            (await db.select().from(schema.verification)).map((row) => row.id)
          ).toEqual(["verification_false"]);
          expect(
            (await db.select().from(schema.session)).map((row) => row.id)
          ).toEqual(["session_false"]);
          expect(
            (await db.select().from(schema.apikey)).map((row) => row.id)
          ).toEqual(["key_false"]);
        });
        expect(
          Option.isNone(yield* attachments.head(destroyed, oldAttachment.key))
        ).toBe(true);
        expect(
          (yield* attachments.get(liveAttachment.key)).length
        ).toBeGreaterThan(0);
        expect(
          (yield* documents.get(oldDocument).pipe(Effect.either))._tag
        ).toBe("Left");
        expect(yield* documents.get(liveDocument)).toBe("live");
        expect(
          yield* jobs.handle({
            _tag: "PurgeScope",
            scope: orgScope(destroyed.organizationId),
          })
        ).toEqual({ _tag: "Done" });
      })
  );
});
