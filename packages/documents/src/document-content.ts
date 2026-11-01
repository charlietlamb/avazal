import { Database } from "@avazal/db/client";
import { makeBrandedId } from "@avazal/ids";
import {
  DocumentInvalid,
  DocumentRevisionId,
  type DocumentId as Id,
} from "@avazal/schema/documents";
import type { Member } from "@avazal/schema/principal";
import { Clock, Effect, Schema } from "effect";
import { DocumentContentStore } from "./repositories/content-store";
import { databaseCall, documentCodec } from "./repositories/document-codec";
import { makeDocumentRepository } from "./repository";
import { DocumentSourceAccess } from "./source-access";
export const documentContent = Effect.gen(function* () {
  const db = yield* Database;
  const access = yield* DocumentSourceAccess;
  const content = yield* DocumentContentStore;
  const codec = yield* documentCodec;
  const repo = makeDocumentRepository(db);
  const authorize = (member: Member, id: Id) =>
    databaseCall(() => repo.binding(member.organizationId, id)).pipe(
      Effect.flatMap((binding) =>
        binding
          ? access.check(member, binding).pipe(
              Effect.map((permission) => ({
                ...permission,
                provider: binding.provider,
                remoteId: binding.remoteObjectId,
                workspaceId: binding.workspaceId,
              }))
            )
          : Effect.succeed(null)
      )
    );
  const now = Clock.currentTimeMillis.pipe(Effect.map((ms) => new Date(ms)));
  const prepare = (
    member: Member,
    id: Id,
    markdown: string,
    parentRevisionId: string | null,
    origin: "native" | "draft" | "remote"
  ) =>
    Effect.gen(function* () {
      const bytes = new TextEncoder().encode(markdown).length;
      if (bytes > 1_000_000) {
        return yield* new DocumentInvalid({
          reason: "Documents may contain at most 1 MB of Markdown",
        });
      }
      const revisionId = yield* makeBrandedId(DocumentRevisionId, "drev");
      const objectKey = `org/${member.organizationId}/documents/${id}/revisions/${revisionId}/body.enc`;
      yield* content.put(member.organizationId, objectKey, markdown);
      return {
        id: revisionId,
        documentId: id,
        organizationId: member.organizationId,
        parentRevisionId,
        actorId: member.userId,
        origin,
        objectKey,
        bytes,
        createdAt: yield* now,
      };
    });
  const draftOf = (member: Member, id: Id) =>
    databaseCall(() =>
      repo.draft(member.organizationId, id, member.userId)
    ).pipe(
      Effect.flatMap((draft) =>
        draft
          ? databaseCall(() =>
              repo.revision(member.organizationId, id, draft.revisionId)
            ).pipe(
              Effect.flatMap((value) => content.get(value.objectKey)),
              Effect.map((markdown) => ({
                revisionId: Schema.decodeUnknownSync(DocumentRevisionId)(
                  draft.revisionId
                ),
                baseRevisionId: Schema.decodeUnknownSync(DocumentRevisionId)(
                  draft.baseRevisionId
                ),
                generation: draft.generation,
                markdown,
              }))
            )
          : Effect.succeed(null)
      )
    );
  const body = (member: Member, id: Id) =>
    Effect.gen(function* () {
      const row = yield* databaseCall(() =>
        repo.node(member.organizationId, id)
      );
      if (row.kind !== "file" || row.revisionId === null) {
        return yield* new DocumentInvalid({
          reason: "Folders have no document content",
        });
      }
      const revisionId = row.revisionId;
      const [node, markdown] = yield* Effect.all(
        [
          codec.node(row),
          databaseCall(() =>
            repo.revision(member.organizationId, id, revisionId)
          ).pipe(Effect.flatMap((revision) => content.get(revision.objectKey))),
        ],
        { concurrency: "unbounded" }
      );
      return { node, markdown };
    });
  const read = (member: Member, id: Id) =>
    Effect.all([authorize(member, id), body(member, id), draftOf(member, id)], {
      concurrency: "unbounded",
    }).pipe(
      Effect.map(([source, { node, markdown }, draft]) => ({
        node,
        markdown,
        draft,
        source,
      })),
      Effect.withSpan("Documents.read")
    );
  return { authorize, prepare, read };
});
