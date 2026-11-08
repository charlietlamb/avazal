import { Database } from "@avazal/db/client";
import {
  DocumentConflict,
  type DocumentId,
  DocumentNotFound,
  DocumentRevision,
  type DocumentRevisionId,
  type RestoreDocument,
} from "@avazal/schema/documents/documents";
import type { Member } from "@avazal/schema/principal";
import { Effect, Schema } from "effect";
import { documentContent } from "../document-content";
import {
  DocumentContentStore,
  revisionObjectKey,
} from "../repositories/content-store";
import { databaseCall } from "../repositories/database-call";
import { makeDocumentRepository, type RevisionRow } from "../repository";
import { makeRevisionWrites } from "./revision-writes";

const revisionView = (row: RevisionRow) =>
  Schema.decodeUnknownSync(DocumentRevision)({
    ...row,
    createdAt: row.createdAt.toISOString(),
  });
export const documentHistory = Effect.gen(function* () {
  const db = yield* Database;
  const content = yield* DocumentContentStore;
  const { authorize, discardIfRefused, prepare, readAs } =
    yield* documentContent;
  const repo = makeDocumentRepository(db);
  const writes = makeRevisionWrites(db);
  const loadRevision = (
    member: Member,
    id: DocumentId,
    revisionId: DocumentRevisionId
  ) =>
    Effect.gen(function* () {
      const source = yield* authorize(member, id);
      const node = yield* databaseCall(() =>
        repo.node(member.organizationId, id)
      );
      const row = yield* databaseCall(() =>
        repo.revision(member.organizationId, id, revisionId)
      );
      if (row.origin === "draft" && row.actorId !== member.userId) {
        return yield* new DocumentNotFound();
      }
      return {
        source,
        node,
        revision: revisionView(row),
        markdown: yield* content.get(revisionObjectKey(row)),
      };
    });
  const revision = (
    member: Member,
    id: DocumentId,
    revisionId: DocumentRevisionId
  ) =>
    loadRevision(member, id, revisionId).pipe(
      Effect.map(({ revision: view, markdown }) => ({
        revision: view,
        markdown,
      })),
      Effect.withSpan("Documents.revision")
    );
  return {
    revision,
    history: (member: Member, id: DocumentId) =>
      Effect.gen(function* () {
        yield* authorize(member, id);
        yield* databaseCall(() => repo.node(member.organizationId, id));
        const rows = yield* databaseCall(() =>
          repo.history(member.organizationId, id)
        );
        return rows.map(revisionView);
      }).pipe(Effect.withSpan("Documents.history")),
    restore: (member: Member, input: RestoreDocument) =>
      Effect.gen(function* () {
        const previous = yield* loadRevision(
          member,
          input.id,
          input.revisionId
        );
        const { source, node } = previous;
        if (node.revisionId !== input.expectedRevisionId) {
          return yield* new DocumentConflict({
            reason: "Document changed before restoring",
          });
        }
        const restored = yield* prepare(
          member,
          input.id,
          previous.markdown,
          input.expectedRevisionId,
          source ? "draft" : "native"
        );
        if (source) {
          yield* discardIfRefused(restored)(
            databaseCall(() =>
              writes.draft(
                restored,
                input.expectedRevisionId,
                input.expectedGeneration,
                "resolve"
              )
            )
          );
        } else {
          yield* discardIfRefused(restored)(
            databaseCall(() => writes.save(restored, input.expectedRevisionId))
          );
        }
        return yield* readAs(member, input.id, source);
      }).pipe(Effect.withSpan("Documents.restore")),
  };
});
