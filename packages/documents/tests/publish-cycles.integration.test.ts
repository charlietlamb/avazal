import { expect, test } from "bun:test";
import type { PublishDocument } from "@avazal/schema/document-sync";
import {
  type DocumentOperationId,
  DocumentRevisionId,
} from "@avazal/schema/documents";
import { seedMember } from "@avazal/testing/fixtures";
import { Effect, Either, Ref, Schema } from "effect";
import { DocumentSync } from "../src/document-sync";
import { Documents } from "../src/documents";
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
