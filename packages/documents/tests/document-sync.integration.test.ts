import { expect, test } from "bun:test";
import { DocumentRevisionId } from "@avazal/schema/documents";
import { Deferred, Effect, Fiber, Option, Ref, Schema } from "effect";
import { DocumentSync } from "../src/document-sync";
import { Documents } from "../src/documents";
import { runSync, source } from "./sync-harness";

const revision = (id: string | null) =>
  Schema.decodeUnknownSync(DocumentRevisionId)(id);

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
        yield* sync.recover();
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
        expect(yield* Ref.get(writes)).toBe(1);
      })
    ),
  30_000
);
