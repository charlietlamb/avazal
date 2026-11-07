import { expect, test } from "bun:test";
import { DocumentRevisionId } from "@avazal/schema/documents/documents";
import { Effect, Either, Schema } from "effect";
import { Documents } from "../src/documents";
import { DocumentSync } from "../src/sync/document-sync";
import { runSync, source } from "./sync/sync-harness";

const revision = Schema.decodeUnknownSync(DocumentRevisionId);

test(
  "a publish from an old editor cannot publish a replacement draft",
  () =>
    runSync(({ member }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        const first = yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "first draft",
        });
        const request = {
          id: initial.node.id,
          expectedGeneration: first.draft?.generation ?? 0,
          idempotencyKey: "first",
          bodyWrite: "replace-document" as const,
        };
        const operation = yield* sync.publish(member, request);
        yield* sync.process(operation.id);
        const published = yield* docs.read(member, initial.node.id);
        expect(published.draft).toBeNull();
        const second = yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(published.node.revisionId),
          expectedGeneration: 0,
          markdown: "second draft",
        });
        const stalePublish = yield* sync
          .publish(member, {
            ...request,
            idempotencyKey: "stale-window",
          })
          .pipe(Effect.either);
        expect(Either.isLeft(stalePublish) && stalePublish.left._tag).toBe(
          "DocumentConflict"
        );
        expect(second.draft?.generation).toBeGreaterThan(
          request.expectedGeneration
        );
        expect((yield* sync.publish(member, request)).id).toBe(operation.id);
        const latest = yield* sync.publish(member, {
          ...request,
          expectedGeneration: second.draft?.generation ?? 0,
          idempotencyKey: "second",
        });
        yield* sync.process(latest.id);
        expect((yield* docs.read(member, initial.node.id)).markdown).toBe(
          "second draft"
        );
      })
    ),
  30_000
);

test(
  "rejecting connected archive preserves identity and publishing",
  () =>
    runSync(({ member }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        const archived = yield* docs
          .archive(member, {
            id: initial.node.id,
            expectedVersion: initial.node.version,
          })
          .pipe(Effect.either);
        expect(Either.isLeft(archived) && archived.left._tag).toBe(
          "DocumentInvalid"
        );
        expect((yield* sync.connect(member, source)).node.id).toBe(
          initial.node.id
        );
        expect((yield* docs.read(member, initial.node.id)).markdown).toBe(
          initial.markdown
        );
        const draft = yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "still connected",
        });
        const operation = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: draft.draft?.generation ?? 0,
          idempotencyKey: "after-rejected-archive",
          bodyWrite: "replace-document",
        });
        yield* sync.process(operation.id);
        expect(
          (yield* sync.operation(member, initial.node.id, operation.id)).state
        ).toBe("verified");
        expect((yield* docs.read(member, initial.node.id)).markdown).toBe(
          "still connected"
        );
      })
    ),
  30_000
);
