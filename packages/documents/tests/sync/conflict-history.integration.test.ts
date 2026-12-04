import { expect, test } from "bun:test";
import { Database } from "@avazal/db/client";
import { documentBinding } from "@avazal/db/schema";
import { seedMember } from "@avazal/db/testing/fixtures";
import { DocumentRevisionId } from "@avazal/schema/documents/documents";
import { eq } from "drizzle-orm";
import { Effect, Ref, Schema } from "effect";
import { Documents } from "../../src/documents";
import { DocumentSync } from "../../src/sync/document-sync";
import { runSync, source } from "./sync-harness";

const revision = Schema.decodeUnknownSync(DocumentRevisionId);

for (const boundary of ["preflight", "readback"] as const) {
  test(
    `${boundary} conflict preserves the observed remote body after later changes`,
    () =>
      runSync(({ member, remote, afterWrite, writes }) =>
        Effect.gen(function* () {
          const sync = yield* DocumentSync;
          const docs = yield* Documents;
          const db = yield* Database;
          const colleague = yield* seedMember(
            member.organizationId,
            "conflict-colleague"
          );
          const initial = yield* sync.connect(member, source);
          const id = initial.node.id;
          const baseRevisionId = revision(initial.node.revisionId);
          const colleagueDraft = yield* docs.saveDraft(colleague, {
            id,
            baseRevisionId,
            expectedGeneration: 0,
            markdown: "Private colleague draft",
          });
          yield* docs.saveDraft(member, {
            id,
            baseRevisionId,
            expectedGeneration: 0,
            markdown: "Submitted local version",
          });
          const operation = yield* sync.publish(member, {
            id,
            expectedGeneration: 1,
            idempotencyKey: boundary,
            bodyWrite: "replace-document",
          });
          const newerDraft = yield* docs.saveDraft(member, {
            id,
            baseRevisionId,
            expectedGeneration: 1,
            markdown: "Newer private typing",
          });
          if (boundary === "preflight") {
            yield* Ref.set(remote, {
              title: "Canvas",
              markdown: "Head imported after the draft base",
            });
            yield* sync.refresh(member, id);
            yield* Ref.set(remote, {
              title: "Canvas",
              markdown: "Observed conflict 日本語 🦦",
            });
          } else {
            yield* Ref.set(
              afterWrite,
              Ref.set(remote, {
                title: "Canvas",
                markdown: "Observed conflict 日本語 🦦",
              })
            );
          }
          const head = (yield* docs.read(member, id)).node;
          const binding = yield* Effect.promise(() =>
            db
              .select()
              .from(documentBinding)
              .where(eq(documentBinding.documentId, id))
          );
          yield* sync.process(operation.id);
          expect((yield* sync.operation(member, id, operation.id)).state).toBe(
            "conflict"
          );
          expect((yield* docs.read(member, id)).node).toEqual(head);
          expect(
            yield* Effect.promise(() =>
              db
                .select()
                .from(documentBinding)
                .where(eq(documentBinding.documentId, id))
            )
          ).toEqual(binding);
          expect((yield* docs.read(member, id)).draft).toEqual(
            newerDraft.draft
          );
          expect((yield* docs.read(colleague, id)).draft).toEqual(
            colleagueDraft.draft
          );
          expect(yield* Ref.get(writes)).toBe(boundary === "preflight" ? 0 : 1);
          yield* Ref.set(remote, {
            title: "Canvas",
            markdown: "Later remote edit",
          });
          yield* sync.refresh(member, id);
          const history = yield* docs.history(member, id);
          const bodies = yield* Effect.forEach(history, (entry) =>
            docs.revision(member, id, entry.id)
          );
          expect(bodies.map((entry) => entry.markdown)).toContain(
            "Observed conflict 日本語 🦦"
          );
          expect((yield* docs.read(member, id)).markdown).toBe(
            "Later remote edit"
          );
          expect((yield* docs.read(member, id)).draft).toEqual(
            newerDraft.draft
          );
          expect((yield* docs.read(colleague, id)).draft).toEqual(
            colleagueDraft.draft
          );
          yield* sync.process(operation.id);
          expect(yield* docs.history(member, id)).toEqual(history);
        })
      ),
    30_000
  );
}
