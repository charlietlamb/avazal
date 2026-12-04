import { expect, test } from "bun:test";
import { seedMember } from "@avazal/db/testing/fixtures";
import {
  type DocumentOperationId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import type { PublishDocument } from "@avazal/schema/documents/sync";
import { Effect, Either, Ref, Schema } from "effect";
import { Documents } from "../../src/documents";
import { DocumentSync } from "../../src/sync/document-sync";
import { runSync, source } from "./sync-harness";

const revision = Schema.decodeUnknownSync(DocumentRevisionId);

test(
  "publish cycles reject stale generations and preserve another author's draft",
  () =>
    runSync(({ member, remote, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const colleague = yield* seedMember(
          member.organizationId,
          "parallel-author"
        );
        const initial = yield* sync.connect(member, source);
        const colleagueDraft = yield* docs.saveDraft(colleague, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "Private alternative\n\n日本語 🦦",
        });
        const prior: Array<{
          request: PublishDocument;
          operationId: DocumentOperationId;
        }> = [];
        for (const body of [
          "# First\n\n**Bold**",
          "# Second\n\n- [ ] Task",
          "# Third\n\n日本語 🦦",
        ]) {
          const before = yield* docs.read(member, initial.node.id);
          const draft = yield* docs.saveDraft(member, {
            id: initial.node.id,
            baseRevisionId: revision(before.node.revisionId),
            expectedGeneration: 0,
            markdown: body,
          });
          for (const old of prior) {
            expect((yield* sync.publish(member, old.request)).id).toBe(
              old.operationId
            );
            const stale = yield* sync
              .publish(member, {
                ...old.request,
                idempotencyKey: `${old.request.idempotencyKey}-stale-${prior.length}`,
              })
              .pipe(Effect.either);
            expect(Either.isLeft(stale) && stale.left._tag).toBe(
              "DocumentConflict"
            );
          }
          const request: PublishDocument = {
            id: initial.node.id,
            expectedGeneration: draft.draft?.generation ?? 0,
            idempotencyKey: `cycle-${prior.length}`,
            bodyWrite: "replace-document",
          };
          const operation = yield* sync.publish(member, request);
          yield* sync.process(operation.id);
          prior.push({ request, operationId: operation.id });
          const current = yield* docs.read(member, initial.node.id);
          expect(current.markdown).toBe(body);
          expect(current.draft).toBeNull();
          expect((yield* Ref.get(remote)).markdown).toBe(body);
          expect((yield* docs.read(colleague, initial.node.id)).draft).toEqual(
            colleagueDraft.draft
          );
          expect(yield* Ref.get(writes)).toBe(prior.length);
        }
      })
    ),
  30_000
);

test(
  "a newer queued autosync follows its author's verified base after a reload",
  () =>
    runSync(({ member, writes }) =>
      Effect.gen(function* () {
        const sync = yield* DocumentSync;
        const docs = yield* Documents;
        const initial = yield* sync.connect(member, source);
        const first = yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: 0,
          markdown: "First queued",
        });
        const one = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: first.draft?.generation ?? 0,
          idempotencyKey: "auto-one",
          bodyWrite: "replace-document",
        });
        const second = yield* docs.saveDraft(member, {
          id: initial.node.id,
          baseRevisionId: revision(initial.node.revisionId),
          expectedGeneration: first.draft?.generation ?? 0,
          markdown: "Newer queued after reload",
        });
        const two = yield* sync.publish(member, {
          id: initial.node.id,
          expectedGeneration: second.draft?.generation ?? 0,
          idempotencyKey: "auto-two",
          bodyWrite: "replace-document",
        });
        yield* sync.process(one.id);
        yield* sync.process(two.id);
        expect(
          (yield* sync.operation(member, initial.node.id, one.id)).state
        ).toBe("verified");
        expect(
          (yield* sync.operation(member, initial.node.id, two.id)).state
        ).toBe("verified");
        const result = yield* docs.read(member, initial.node.id);
        expect(result.markdown).toBe("Newer queued after reload");
        expect(result.draft).toBeNull();
        expect(yield* Ref.get(writes)).toBe(2);
      })
    ),
  30_000
);
