import { expect, test } from "bun:test";
import { Database } from "@avazal/db/client";
import { documentBinding, documentSyncOperation } from "@avazal/db/schema";
import {
  DocumentInvalid,
  DocumentRevisionId,
  DocumentStorageFailed,
} from "@avazal/schema/documents/documents";
import { eq, gt } from "drizzle-orm";
import {
  Clock,
  Deferred,
  Effect,
  Either,
  Fiber,
  Option,
  Ref,
  Schema,
} from "effect";
import { Documents } from "../../src/documents";
import { makeOperationRepository } from "../../src/operations/operation-repository";
import { DocumentSync } from "../../src/sync/document-sync";
import { makeSyncRepository } from "../../src/sync/sync-repository";
import { runSync, source } from "./sync-harness";

const SHA256_HEX = /^[a-f0-9]{64}$/;
const revision = (id: string | null) =>
  Schema.decodeUnknownSync(DocumentRevisionId)(id);

test(
  "reopening reads the stored revision and draft without importing Slack",
  () =>
    runSync(({ member, remote, readOnce, accessFailure }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "unsaved locally",
        });
        yield* Ref.set(remote, { title: "Canvas", markdown: "new remote" });
        yield* Ref.set(
          readOnce,
          Option.some(Effect.die("Open must not import"))
        );
        const reopened = yield* sync.connect(member, source);
        expect(reopened.node.revisionId).toBe(initial.node.revisionId);
        expect(reopened.markdown).toBe("base");
        expect(reopened.draft?.markdown).toBe("unsaved locally");
        expect(Option.isSome(yield* Ref.get(readOnce))).toBe(true);
        yield* Ref.set(readOnce, Option.none());
        yield* sync.refreshSource(source.workspaceId, source.remoteObjectId);
        const refreshed = yield* sync.connect(member, source);
        expect(refreshed.markdown).toBe("new remote");
        expect(refreshed.draft?.markdown).toBe("unsaved locally");
        yield* Ref.set(
          accessFailure,
          Option.some(new DocumentInvalid({ reason: "Access revoked" }))
        );
        expect(
          Either.isLeft(yield* Effect.either(sync.connect(member, source)))
        ).toBe(true);
      })
    ),
  30_000
);

test(
  "connect deduplicates, refresh preserves drafts, publish conflicts then converges",
  () =>
    runSync(({ member, remote, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        const again = yield* sync.connect(member, source);
        expect(again.node.id).toBe(initial.node.id);
        expect(yield* docs.list(member)).toHaveLength(1);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "local",
        });
        yield* Ref.set(remote, {
          title: "Renamed remotely",
          markdown: "remote",
        });
        const refreshed = yield* sync.refresh(member, initial.node.id);
        expect(refreshed.markdown).toBe("remote");
        expect(refreshed.draft?.markdown).toBe("local");
        const queued = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "conflict",
          bodyWrite: "replace-document",
        });
        yield* sync.process(queued.id);
        const conflicted = yield* sync.operation(
          member,
          initial.node.id,
          queued.id
        );
        expect(conflicted.state).toBe("conflict");
        expect(yield* Ref.get(writes)).toBe(0);
        const resolved = yield* docs.resolveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(refreshed.node.revisionId),
          expectedGeneration: 1,
          markdown: "resolved",
        });
        expect(resolved.draft?.generation).toBe(2);
        const resolution = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 2,
          idempotencyKey: "resolution",
          bodyWrite: "replace-document",
        });
        yield* sync.process(resolution.id);
        expect(
          (yield* sync.operation(member, initial.node.id, resolution.id)).state
        ).toBe("verified");
        expect((yield* Ref.get(remote)).markdown).toBe("resolved");
      })
    ),
  30_000
);

test(
  "publish is verified and repeated idempotency keys never reapply",
  () =>
    runSync(({ member, remote, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "published",
        });
        const request = {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "publish-one",
          bodyWrite: "replace-document" as const,
        };
        const queued = yield* sync.publish(member, request);
        yield* sync.process(queued.id);
        const published = yield* sync.operation(
          member,
          initial.node.id,
          queued.id
        );
        expect(published.state).toBe("verified");
        expect((yield* Ref.get(remote)).markdown).toBe("published");
        expect((yield* docs.read(member, initial.node.id)).draft).toBeNull();
        expect((yield* sync.publish(member, request)).id).toBe(published.id);
        expect(yield* Ref.get(writes)).toBe(1);
        const db = yield* Database;
        const [stored] = yield* Effect.promise(() =>
          db
            .select()
            .from(documentSyncOperation)
            .where(eq(documentSyncOperation.id, published.id))
        );
        expect(stored?.idempotencyKey).toMatch(SHA256_HEX);
        expect(stored?.idempotencyKey).not.toContain(request.idempotencyKey);
      })
    ),
  30_000
);

test(
  "response lost after write recovers through readback without duplicate write",
  () =>
    runSync(({ member, mode, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "accepted",
        });
        yield* Ref.set(mode, "lost");
        const op = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "lost-response",
          bodyWrite: "replace-document",
        });
        yield* sync.process(op.id);
        expect(
          (yield* sync.operation(member, initial.node.id, op.id)).state
        ).toBe("unknown");
        expect(
          (yield* docs.read(member, initial.node.id)).draft?.markdown
        ).toBe("accepted");
        yield* sync.process(op.id);
        expect(
          (yield* sync.operation(member, initial.node.id, op.id)).state
        ).toBe("verified");
        expect(yield* Ref.get(writes)).toBe(1);
      })
    ),
  30_000
);

test(
  "partial multi-step publish remains unknown and preserves draft on repeated recovery",
  () =>
    runSync(({ member, mode, remote, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "base partial done",
        });
        yield* Ref.set(mode, "partial");
        const op = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "partial",
          bodyWrite: "replace-document",
        });
        yield* sync.process(op.id);
        yield* sync.recover();
        yield* sync.recover();
        expect(
          (yield* sync.operation(member, initial.node.id, op.id)).state
        ).toBe("unknown");
        expect((yield* Ref.get(remote)).markdown).toBe("base partial");
        expect(yield* Ref.get(writes)).toBe(1);
        expect(
          (yield* docs.read(member, initial.node.id)).draft?.markdown
        ).toBe("base partial done");
      })
    ),
  30_000
);

test(
  "late inbound reads cannot overwrite a newer imported revision",
  () =>
    runSync(({ member, remote, readOnce }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        const started = yield* Deferred.make<void>();
        const release = yield* Deferred.make<void>();
        yield* Ref.set(
          readOnce,
          Option.some(
            Effect.gen(function* () {
              yield* Deferred.succeed(started, undefined);
              yield* Deferred.await(release);
              return { title: "Canvas", markdown: "older remote" };
            })
          )
        );
        const slow = yield* Effect.fork(sync.refresh(member, initial.node.id));
        yield* Deferred.await(started);
        yield* Ref.set(remote, { title: "Canvas", markdown: "newer remote" });
        yield* sync.refresh(member, initial.node.id);
        yield* Deferred.succeed(release, undefined);
        yield* Fiber.join(slow);
        expect((yield* docs.read(member, initial.node.id)).markdown).toBe(
          "newer remote"
        );
      })
    ),
  30_000
);

test(
  "typing during publish retains the later draft generation",
  () =>
    runSync(({ member, afterWrite, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "publish this",
        });
        yield* Ref.set(
          afterWrite,
          docs
            .saveDraft(member, {
              id: initial.node.id,
              baseRevisionId: revision(initial.node.revisionId),
              expectedGeneration: 1,
              markdown: "later typing",
            })
            .pipe(Effect.asVoid)
        );
        const op = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "typing",
          bodyWrite: "replace-document",
        });
        yield* Effect.all([sync.process(op.id), sync.process(op.id)], {
          concurrency: "unbounded",
        });
        expect(
          (yield* sync.operation(member, initial.node.id, op.id)).state
        ).toBe("verified");
        const current = yield* docs.read(member, initial.node.id);
        expect(current.markdown).toBe("publish this");
        expect(current.draft?.markdown).toBe("later typing");
        expect(current.draft?.generation).toBe(2);
        expect(current.draft?.baseRevisionId).toBe(
          revision(current.node.revisionId)
        );
        yield* Ref.set(afterWrite, Effect.void);
        const next = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 2,
          idempotencyKey: "typing-next",
          bodyWrite: "replace-document",
        });
        yield* sync.process(next.id);
        expect(
          (yield* sync.operation(member, initial.node.id, next.id)).state
        ).toBe("verified");
        expect((yield* docs.read(member, initial.node.id)).markdown).toBe(
          "later typing"
        );
        expect(yield* Ref.get(writes)).toBe(2);
      })
    ),
  30_000
);

test(
  "revocation never releases an in-flight unknown publish barrier",
  () =>
    runSync(({ member, afterWrite, membershipActive, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const db = yield* Database;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "in flight",
        });
        const started = yield* Deferred.make<void>();
        const release = yield* Deferred.make<void>();
        yield* Ref.set(
          afterWrite,
          Effect.zipRight(
            Deferred.succeed(started, undefined),
            Deferred.await(release)
          )
        );
        const op = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "in-flight",
          bodyWrite: "replace-document",
        });
        const pending = yield* Effect.fork(sync.process(op.id));
        yield* Deferred.await(started);
        yield* Ref.set(membershipActive, false);
        yield* sync.process(op.id);
        expect(
          (yield* sync.operation(member, initial.node.id, op.id)).state
        ).toBe("applying");
        yield* Effect.promise(() =>
          db
            .update(documentSyncOperation)
            .set({ leaseUntil: new Date(0) })
            .where(eq(documentSyncOperation.id, op.id))
        );
        yield* sync.process(op.id);
        expect(
          (yield* sync.operation(member, initial.node.id, op.id)).state
        ).toBe("unknown");
        const blocked = yield* sync
          .publish(member, {
            id: initial.node.id,
            expectedGeneration: 1,
            idempotencyKey: "next-write",
            bodyWrite: "replace-document",
          })
          .pipe(Effect.either);
        expect(Either.isLeft(blocked) && blocked.left._tag).toBe(
          "DocumentConflict"
        );
        expect(yield* Ref.get(writes)).toBe(1);
        yield* Deferred.succeed(release, undefined);
        yield* Fiber.join(pending);
      })
    ),
  30_000
);

test(
  "unknown readbacks back off and cannot starve new queued work",
  () =>
    runSync(({ member, mode }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const db = yield* Database;
        const ops = makeOperationRepository(db);
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "accepted",
        });
        yield* Ref.set(mode, "lost");
        const op = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "backoff",
          bodyWrite: "replace-document",
        });
        yield* sync.process(op.id);
        const current = yield* Effect.promise(() => ops.get(op.id));
        const now = new Date(yield* Clock.currentTimeMillis);
        expect(current.retryAt && current.retryAt > now).toBe(true);
        expect(
          (yield* Effect.promise(() => ops.due(now))).some(
            (row) => row.id === op.id
          )
        ).toBe(false);
        const other = yield* sync.connect(member, {
          ...source,
          remoteObjectId: "another",
        });
        yield* docs.saveDraft(member, {
          id: other.node.id,
          baseRevisionId: revision(other.node.revisionId),
          expectedGeneration: 0,
          markdown: "new",
        });
        const queued = yield* sync.publish(member, {
          id: other.node.id,
          expectedGeneration: 1,
          idempotencyKey: "fresh",
          bodyWrite: "replace-document",
        });
        const backlog = Array.from({ length: 105 }, (_, index) => ({
          ...current,
          id: `dop_backlog_${index}`,
          idempotencyKey: `backlog-${index}`,
          retryAt: new Date(0),
          updatedAt: new Date(0),
        }));
        yield* Effect.promise(() =>
          db.insert(documentSyncOperation).values(backlog)
        );
        const due = yield* Effect.promise(() => ops.due(now));
        expect(due).toHaveLength(100);
        yield* Effect.forEach(due, (row) =>
          Effect.promise(() => ops.mark(row, "unknown", now))
        );
        expect(
          (yield* Effect.promise(() => ops.due(now))).some(
            (row) => row.id === queued.id
          )
        ).toBe(true);
      })
    ),
  30_000
);

test(
  "oldest-first repair reaches every binding beyond its batch size",
  () =>
    runSync(({ member, remote }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const db = yield* Database;
        const connected = yield* Effect.forEach(
          Array.from({ length: 35 }, (_, index) => index),
          (index) =>
            sync.connect(member, {
              ...source,
              remoteObjectId: `canvas-${index}`,
            })
        );
        yield* Effect.promise(() =>
          db.update(documentBinding).set({ refreshedAt: new Date(0) })
        );
        yield* Ref.set(remote, { title: "Canvas", markdown: "new" });
        yield* sync.refreshAll();
        const first = yield* Effect.promise(() =>
          db.select().from(documentBinding)
        );
        expect(
          first.filter((row) => row.refreshedAt?.getTime() === 0)
        ).toHaveLength(3);
        const old = new Date(
          (yield* Clock.currentTimeMillis) - 7 * 60 * 60 * 1000
        );
        yield* Effect.promise(() =>
          db
            .update(documentBinding)
            .set({ refreshedAt: old })
            .where(gt(documentBinding.refreshedAt, new Date(0)))
        );
        yield* sync.refreshAll();
        const bodies = yield* Effect.forEach(connected, (item) =>
          docs.read(member, item.node.id)
        );
        expect(bodies.every((item) => item.markdown === "new")).toBe(true);
      })
    ),
  30_000
);

test(
  "temporary saved-plan read failure stays typed and later recovery succeeds",
  () =>
    runSync(({ member, mode, contentFailure, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "accepted",
        });
        yield* Ref.set(mode, "lost");
        const op = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "storage-recovery",
          bodyWrite: "replace-document",
        });
        yield* sync.process(op.id);
        yield* Ref.set(contentFailure, true);
        yield* sync.process(op.id);
        expect(
          (yield* sync.operation(member, initial.node.id, op.id)).state
        ).toBe("unknown");
        yield* Ref.set(contentFailure, false);
        yield* sync.process(op.id);
        expect(
          (yield* sync.operation(member, initial.node.id, op.id)).state
        ).toBe("verified");
        expect(yield* Ref.get(writes)).toBe(1);
      })
    ),
  30_000
);

test(
  "unacknowledged append remains unknown even if an independent edit matches expected content",
  () =>
    runSync(({ member, mode, remote, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "base tail",
        });
        yield* Ref.set(mode, "delayed-append");
        const op = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "pending-append",
          bodyWrite: "append-only",
        });
        yield* sync.process(op.id);
        expect((yield* Ref.get(remote)).markdown).toBe("base");
        yield* Ref.set(remote, { title: "Canvas", markdown: "base tail" });
        yield* sync.process(op.id);
        expect(
          (yield* sync.operation(member, initial.node.id, op.id)).state
        ).toBe("unknown");
        yield* Ref.update(remote, (snapshot) => ({
          ...snapshot,
          markdown: `${snapshot.markdown} tail`,
        }));
        yield* sync.process(op.id);
        expect((yield* Ref.get(remote)).markdown).toBe("base tail tail");
        expect(
          (yield* sync.operation(member, initial.node.id, op.id)).state
        ).toBe("unknown");
        expect(yield* Ref.get(writes)).toBe(1);
        expect(
          (yield* docs.read(member, initial.node.id)).draft?.markdown
        ).toBe("base tail");
      })
    ),
  30_000
);

test(
  "unavailable connected rows do not prevent listing native documents",
  () =>
    runSync(({ member, accessFailure }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const linked = yield* sync.connect(member, source);
        const native = yield* docs.create(member, {
          parentId: null,
          name: "Native",
          kind: "file",
          markdown: "available",
        });
        for (const failure of [
          new DocumentInvalid({ reason: "Missing scope" }),
          new DocumentStorageFailed({ reason: "Provider unavailable" }),
        ]) {
          yield* Ref.set(accessFailure, Option.some(failure));
          expect((yield* docs.list(member)).map((node) => node.id)).toEqual([
            native.id,
          ]);
          const read = yield* docs
            .read(member, linked.node.id)
            .pipe(Effect.either);
          expect(Either.isLeft(read) && read.left._tag).toBe(failure._tag);
        }
      })
    ),
  30_000
);

test(
  "a publish interrupted before it reached the source is retried and verified",
  () =>
    runSync(({ member, remote, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const db = yield* Database;
        const initial = yield* sync.connect(member, source);
        yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "local",
        });
        const queued = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: 1,
          idempotencyKey: "interrupted",
          bodyWrite: "replace-document",
        });
        yield* Effect.promise(() =>
          db
            .update(documentSyncOperation)
            .set({ state: "unknown", attempts: 1, fence: 1 })
            .where(eq(documentSyncOperation.id, queued.id))
        );
        yield* sync.process(queued.id);
        expect(
          (yield* sync.operation(member, initial.node.id, queued.id)).state
        ).toBe("queued");
        yield* sync.process(queued.id);
        expect(
          (yield* sync.operation(member, initial.node.id, queued.id)).state
        ).toBe("verified");
        expect((yield* Ref.get(remote)).markdown).toBe("local");
        expect(yield* Ref.get(writes)).toBe(1);
      })
    ),
  30_000
);

test(
  "blank connected canvases stay out of the list until they hold content",
  () =>
    runSync(({ member, remote }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        yield* Ref.set(remote, { title: "Canvas", markdown: "" });
        const blank = yield* sync.connect(member, source);
        const native = yield* docs.create(member, {
          parentId: null,
          name: "Untitled",
          kind: "file",
        });
        const listed = () =>
          docs.list(member).pipe(Effect.map((nodes) => nodes.map((n) => n.id)));
        expect(yield* listed()).toEqual([native.id]);
        yield* docs.saveDraft(member, {
          id: blank.node.id,
          baseRevisionId: revision(blank.node.revisionId),
          expectedGeneration: 0,
          markdown: "typing",
        });
        expect(yield* listed()).toContain(blank.node.id);
        yield* Ref.set(remote, { title: "Canvas", markdown: "filled" });
        yield* sync.refresh(member, blank.node.id);
        expect(yield* listed()).toContain(blank.node.id);
      })
    ),
  30_000
);

test(
  "a failing source backs off, stays hidden without rechecking, and recovers",
  () =>
    runSync(({ member, accessFailure, remote }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const db = yield* Database;
        const linked = yield* sync.connect(member, source);
        const hours = (count: number) =>
          Clock.currentTimeMillis.pipe(
            Effect.map((now) => new Date(now - count * 60 * 60 * 1000))
          );
        const binding = () =>
          Effect.promise(() =>
            db
              .select()
              .from(documentBinding)
              .where(eq(documentBinding.documentId, linked.node.id))
          ).pipe(Effect.map(([row]) => row));
        yield* Effect.promise(() =>
          db.update(documentBinding).set({ refreshedAt: new Date(0) })
        );
        yield* Ref.set(
          accessFailure,
          Option.some(new DocumentStorageFailed({ reason: "Slack failed" }))
        );
        yield* sync.refreshAll();
        const failed = yield* binding();
        expect(failed?.unavailableAt).not.toBeNull();

        yield* Ref.set(accessFailure, Option.none());
        expect(yield* docs.list(member)).toEqual([]);

        const backedOff = {
          unavailableAt: yield* hours(72),
          refreshedAt: yield* hours(7),
        };
        yield* Effect.promise(() => db.update(documentBinding).set(backedOff));
        yield* sync.refreshAll();
        expect((yield* binding())?.refreshedAt).toEqual(backedOff.refreshedAt);

        const due = {
          unavailableAt: yield* hours(8),
          refreshedAt: yield* hours(7),
        };
        yield* Effect.promise(() => db.update(documentBinding).set(due));
        yield* Ref.set(remote, { title: "Canvas", markdown: "back" });
        yield* sync.refreshAll();
        expect((yield* binding())?.unavailableAt).toBeNull();
        expect((yield* docs.read(member, linked.node.id)).markdown).toBe(
          "back"
        );
        expect((yield* docs.list(member)).map((node) => node.id)).toEqual([
          linked.node.id,
        ]);
      })
    ),
  30_000
);

test(
  "two workers claiming stale bindings at once never take the same one",
  () =>
    runSync(({ member }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const db = yield* Database;
        const linked = yield* Effect.forEach(
          Array.from({ length: 40 }, (_, index) => `canvas-${index}`),
          (remoteObjectId) =>
            sync
              .connect(member, { ...source, remoteObjectId })
              .pipe(Effect.map(({ node }) => node.id))
        );
        yield* Effect.promise(() =>
          db.update(documentBinding).set({ refreshedAt: new Date(0) })
        );
        const now = new Date(yield* Clock.currentTimeMillis);
        const workers = [makeSyncRepository(db), makeSyncRepository(db)];
        const claims = yield* Effect.promise(() =>
          Promise.all(workers.map((worker) => worker.claimStale(now)))
        );
        const claimed = claims.flat().map((binding) => binding.documentId);
        expect(claims.every((claim) => claim.length > 0)).toBe(true);
        expect(claimed.toSorted()).toEqual(linked.toSorted());
        expect(
          yield* Effect.promise(() => makeSyncRepository(db).claimStale(now))
        ).toEqual([]);
      })
    ),
  30_000
);
