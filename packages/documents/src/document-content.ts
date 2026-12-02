import { Database } from "@avazal/db/client";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  DocumentInvalid,
  DocumentRevisionId,
  type DocumentRevisionOrigin,
  type DocumentId as Id,
} from "@avazal/schema/documents/documents";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { DateTime, Effect, Schema } from "effect";
import {
  DocumentContentStore,
  revisionObjectKey,
} from "./repositories/content-store";
import { databaseCall } from "./repositories/database-call";
import { documentCodec } from "./repositories/document-codec";
import { makeDocumentRepository } from "./repository";
import { sourceVisibility } from "./sources/source-visibility";
import type { BindingRow } from "./sync/sync-repository";

const isChatWorkspaceId = Schema.is(ChatWorkspaceId);
const REFUSED = new Set([
  "DocumentConflict",
  "DocumentInvalid",
  "DocumentNotFound",
]);
type RevisionKey = Parameters<typeof revisionObjectKey>[0];
export const sourceOf = (
  binding: BindingRow,
  permission: { readonly canWrite: boolean; readonly url: string | null }
) => ({
  ...permission,
  provider: binding.provider,
  remoteId: binding.remoteObjectId,
  workspaceId: isChatWorkspaceId(binding.workspaceId)
    ? binding.workspaceId
    : undefined,
});
type DocumentSource = ReturnType<typeof sourceOf>;
export const documentContent = Effect.gen(function* () {
  const db = yield* Database;
  const visibility = yield* sourceVisibility;
  const content = yield* DocumentContentStore;
  const codec = yield* documentCodec;
  const repo = makeDocumentRepository(db);
  const authorize = (member: Member, id: Id) =>
    databaseCall(() => repo.binding(member.organizationId, id)).pipe(
      Effect.flatMap((binding) =>
        binding
          ? visibility
              .check(member, binding)
              .pipe(Effect.map((permission) => sourceOf(binding, permission)))
          : Effect.succeed(null)
      )
    );
  const storedMarkdown = (org: string, id: string, revisionId: string) =>
    content.get(
      revisionObjectKey({ id: revisionId, documentId: id, organizationId: org })
    );
  const revisionMarkdown = (org: string, id: string, revisionId: string) =>
    databaseCall(() => repo.revision(org, id, revisionId)).pipe(
      Effect.zipRight(storedMarkdown(org, id, revisionId))
    );
  const prepare = (
    member: Member,
    id: Id,
    markdown: string,
    parentRevisionId: string | null,
    origin: DocumentRevisionOrigin
  ) =>
    Effect.gen(function* () {
      const bytes = new TextEncoder().encode(markdown).length;
      if (bytes > 1_000_000) {
        return yield* new DocumentInvalid({
          reason: "Documents may contain at most 1 MB of Markdown",
        });
      }
      const revisionId = yield* makeBrandedId(DocumentRevisionId, "drev");
      yield* content.put(
        member.organizationId,
        revisionObjectKey({
          id: revisionId,
          documentId: id,
          organizationId: member.organizationId,
        }),
        markdown
      );
      return {
        id: revisionId,
        documentId: id,
        organizationId: member.organizationId,
        parentRevisionId,
        actorId: member.userId,
        origin,
        bytes,
        createdAt: yield* DateTime.nowAsDate,
      };
    });
  const draftOf = (member: Member, id: Id) =>
    databaseCall(() =>
      repo.draft(member.organizationId, id, member.userId)
    ).pipe(
      Effect.flatMap((draft) =>
        draft
          ? storedMarkdown(member.organizationId, id, draft.revisionId).pipe(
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
          storedMarkdown(member.organizationId, id, revisionId),
        ],
        { concurrency: "unbounded" }
      );
      return { node, markdown };
    });
  const stored = (member: Member, id: Id) =>
    Effect.all([body(member, id), draftOf(member, id)], {
      concurrency: "unbounded",
    }).pipe(
      Effect.map(([{ node, markdown }, draft]) => ({ node, markdown, draft }))
    );
  const readAs = (member: Member, id: Id, source: DocumentSource | null) =>
    stored(member, id).pipe(
      Effect.map((document) => ({ ...document, source })),
      Effect.withSpan("Documents.read")
    );
  const read = (member: Member, id: Id) =>
    Effect.all([authorize(member, id), stored(member, id)], {
      concurrency: "unbounded",
    }).pipe(
      Effect.map(([source, document]) => ({ ...document, source })),
      Effect.withSpan("Documents.read")
    );
  /* A write refused with a typed outcome never committed, so nothing will
     reference the body prepare just uploaded. */
  const discardIfRefused =
    (revision: RevisionKey | null) =>
    <A, E extends { readonly _tag: string }, R>(
      write: Effect.Effect<A, E, R>
    ) =>
      write.pipe(
        Effect.tapError((error) =>
          revision !== null && REFUSED.has(error._tag)
            ? content.remove(revisionObjectKey(revision))
            : Effect.void
        )
      );
  return {
    authorize,
    discardIfRefused,
    prepare,
    read,
    readAs,
    revisionMarkdown,
  };
});
