import { expect, test } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  documentBinding,
  documentSyncOperation,
  fileNode,
} from "@avazal/db/schema";
import {
  DocumentInvalid,
  DocumentRevisionId,
  DocumentStorageFailed,
} from "@avazal/schema/documents/documents";
import { eq } from "drizzle-orm";
import { Clock, Effect, Either, Option, Ref, Schema } from "effect";
import { Documents } from "../src/documents";
import { makeOperationRepository } from "../src/operations/operation-repository";
import { DocumentSync } from "../src/sync/document-sync";
import { runSync, source } from "./sync/sync-harness";

const revision = (id: string | null) =>
  Schema.decodeUnknownSync(DocumentRevisionId)(id);

test(
  "blocked queued publishes cannot starve the unknown operation that releases them",
  () =>
    runSync(({ member, mode, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const db = yield* Database;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "accepted",
        });
        const operations = yield* Effect.forEach(
          Array.from({ length: 101 }, (_, index) => index),
          (index) =>
            sync.publish(member, {
              id: initial.node.id,
              expectedGeneration: 1,
              idempotencyKey: `queue-pressure-${index}`,
              bodyWrite: "replace-document",
            })
        );
        const first = operations[0];
        if (!first) {
          return yield* Effect.die("Missing publish fixture");
        }
        yield* Ref.set(mode, "lost");
        yield* sync.process(first.id);
        expect(
          (yield* sync.operation(member, initial.node.id, first.id)).state
        ).toBe("unknown");
        yield* Effect.promise(() =>
          db
            .update(documentSyncOperation)
            .set({ retryAt: new Date(0) })
            .where(eq(documentSyncOperation.id, first.id))
        );
        yield* sync.recover();
        expect(
          (yield* sync.operation(member, initial.node.id, first.id)).state
        ).toBe("verified");
        expect(yield* Ref.get(writes)).toBe(1);
      })
    ),
  30_000
);

test(
  "archiving during preflight prevents the pending remote mutation",
  () =>
    runSync(({ member, readOnce, remote, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const db = yield* Database;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "must not publish",
        });
        const operation = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "archive-preflight",
          bodyWrite: "replace-document",
        });
        yield* Ref.set(
          readOnce,
          Option.some(
            Effect.promise(() =>
              db
                .update(fileNode)
                .set({ archivedAt: new Date() })
                .where(eq(fileNode.id, initial.node.id))
            ).pipe(Effect.flatMap(() => Ref.get(remote)))
          )
        );
        yield* sync.process(operation.id);
        expect(yield* Ref.get(writes)).toBe(0);
        expect((yield* Ref.get(remote)).markdown).toBe("base");
        const stored = yield* Effect.promise(() =>
          makeOperationRepository(db).get(operation.id)
        );
        expect(stored.state).toBe("failed");
      })
    ),
  30_000
);

test(
  "uncertain publishes cannot fill every background refresh slot",
  () =>
    runSync(({ member, remote }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const db = yield* Database;
        const connected = yield* Effect.forEach(
          Array.from({ length: 33 }, (_, index) => index),
          (index) =>
            sync.connect(member, {
              ...source,
              remoteObjectId: `refresh-pressure-${index}`,
            })
        );
        const blocked = connected.slice(0, 32);
        const last = connected[32];
        if (!last) {
          return yield* Effect.die("Missing refresh fixture");
        }
        yield* Effect.promise(() =>
          db.update(documentBinding).set({ refreshedAt: new Date(0) })
        );
        yield* Effect.promise(() =>
          db
            .update(documentBinding)
            .set({ refreshedAt: new Date(1) })
            .where(eq(documentBinding.documentId, last.node.id))
        );
        const now = new Date(yield* Clock.currentTimeMillis);
        yield* Effect.promise(() =>
          db.insert(documentSyncOperation).values(
            blocked.map((document, index) => ({
              id: `dop_refresh_blocked_${index}`,
              organizationId: member.organizationId,
              documentId: document.node.id,
              actorId: member.userId,
              idempotencyKey: `refresh-blocked-${index}`,
              state: "unknown" as const,
              revisionId: revision(document.node.revisionId),
              baseRevisionId: revision(document.node.revisionId),
              draftGeneration: 1,
              bodyWrite: "replace-document" as const,
              createdAt: now,
              updatedAt: now,
            }))
          )
        );
        yield* Ref.set(remote, {
          title: "Canvas",
          markdown: "new inbound content",
        });
        yield* sync.refreshAll();
        expect((yield* docs.read(member, last.node.id)).markdown).toBe(
          "new inbound content"
        );
        const protectedBodies = yield* Effect.forEach(blocked, (document) =>
          docs.read(member, document.node.id)
        );
        expect(
          protectedBodies.every((document) => document.markdown === "base")
        ).toBe(true);
      })
    ),
  30_000
);

test(
  "a transient access failure keeps a queued publish queued, a refusal fails it",
  () =>
    runSync(({ member, accessFailure, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const ops = makeOperationRepository(yield* Database);
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "local",
        });
        const transient = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "transient-access",
          bodyWrite: "replace-document",
        });
        yield* Ref.set(
          accessFailure,
          Option.some(
            new DocumentStorageFailed({ reason: "Slack is unavailable" })
          )
        );
        const failed = yield* Effect.either(sync.process(transient.id));
        expect(Either.isLeft(failed)).toBe(true);
        expect((yield* Effect.promise(() => ops.get(transient.id))).state).toBe(
          "queued"
        );
        yield* Ref.set(accessFailure, Option.none());
        yield* sync.process(transient.id);
        expect((yield* Effect.promise(() => ops.get(transient.id))).state).toBe(
          "verified"
        );
        expect(yield* Ref.get(writes)).toBe(1);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(
            (yield* docs.read(member, initial.node.id)).node.revisionId
          ),
          expectedGeneration: 0,
          markdown: "refused",
        });
        const refused = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 2,
          idempotencyKey: "refused-access",
          bodyWrite: "replace-document",
        });
        yield* Ref.set(
          accessFailure,
          Option.some(new DocumentInvalid({ reason: "Missing scope" }))
        );
        yield* sync.process(refused.id);
        expect((yield* Effect.promise(() => ops.get(refused.id))).state).toBe(
          "failed"
        );
      })
    ),
  30_000
);
