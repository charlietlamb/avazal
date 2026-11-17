import {
  documentBinding,
  documentDraft,
  documentRevision,
  documentSyncOperation,
  fileNode,
} from "@avazal/db/schema";
import {
  DocumentConflict,
  DocumentInvalid,
} from "@avazal/schema/documents/documents";
import { and, eq, max } from "drizzle-orm";
import {
  type DocumentDatabase,
  type DocumentTransaction,
  lockOrganization,
  nodeWhere,
  requireNode,
} from "../repository";

export type DraftMode = "edit" | "resolve";

const nextDraftGeneration = async (
  tx: DocumentTransaction,
  revision: typeof documentRevision.$inferInsert & { actorId: string },
  draft: typeof documentDraft.$inferSelect | undefined
) => {
  if (draft) {
    return draft.generation + 1;
  }
  const [previous] = await tx
    .select({ generation: max(documentSyncOperation.draftGeneration) })
    .from(documentSyncOperation)
    .where(
      and(
        eq(documentSyncOperation.organizationId, revision.organizationId),
        eq(documentSyncOperation.documentId, revision.documentId),
        eq(documentSyncOperation.actorId, revision.actorId)
      )
    );
  return (previous?.generation ?? 0) + 1;
};

const lockFile = async (tx: DocumentTransaction, org: string, id: string) => {
  await lockOrganization(tx, org);
  const node = await requireNode(tx, org, id);
  if (node.kind !== "file") {
    throw new DocumentInvalid({ reason: "Folders have no content" });
  }
  return node;
};

export const makeRevisionWrites = (db: DocumentDatabase) => ({
  save: (revision: typeof documentRevision.$inferInsert, expected: string) =>
    db.transaction(async (tx) => {
      const { organizationId: org, documentId: id } = revision;
      const node = await lockFile(tx, org, id);
      if (node.revisionId !== expected) {
        throw new DocumentConflict({
          reason: "Document changed; reload before saving",
        });
      }
      const [binding] = await tx
        .select()
        .from(documentBinding)
        .where(eq(documentBinding.documentId, id));
      if (binding) {
        throw new DocumentInvalid({
          reason: "Connected documents must be edited as drafts",
        });
      }
      await tx.insert(documentRevision).values(revision);
      await tx
        .update(fileNode)
        .set({
          revisionId: revision.id,
          version: node.version + 1,
          updatedAt: revision.createdAt,
        })
        .where(nodeWhere(org, id));
    }),
  draft: (
    revision: typeof documentRevision.$inferInsert & { actorId: string },
    baseRevisionId: string,
    expectedGeneration: number,
    mode: DraftMode = "edit"
  ) =>
    db.transaction(async (tx) => {
      const {
        organizationId: org,
        documentId: id,
        actorId: authorId,
      } = revision;
      const node = await lockFile(tx, org, id);
      const [draft] = await tx
        .select()
        .from(documentDraft)
        .where(
          and(
            eq(documentDraft.documentId, id),
            eq(documentDraft.authorId, authorId)
          )
        );
      if ((draft?.generation ?? 0) !== expectedGeneration) {
        throw new DocumentConflict({
          reason: "Draft changed in another window",
        });
      }
      if (mode === "resolve" && node.revisionId !== baseRevisionId) {
        throw new DocumentConflict({
          reason: "Remote revision changed before resolving",
        });
      }
      if (draft && draft.baseRevisionId !== baseRevisionId && mode === "edit") {
        throw new DocumentConflict({
          reason: "Draft base changed; resolve the conflict first",
        });
      }
      const [base] = await tx
        .select()
        .from(documentRevision)
        .where(
          and(
            eq(documentRevision.id, baseRevisionId),
            eq(documentRevision.documentId, id),
            eq(documentRevision.organizationId, org)
          )
        );
      if (!base || base.origin === "draft") {
        throw new DocumentInvalid({
          reason: "Draft base must be a document revision",
        });
      }
      const generation = await nextDraftGeneration(tx, revision, draft);
      await tx.insert(documentRevision).values(revision);
      await tx
        .insert(documentDraft)
        .values({
          documentId: id,
          organizationId: org,
          authorId,
          baseRevisionId,
          revisionId: revision.id,
          generation,
        })
        .onConflictDoUpdate({
          target: [documentDraft.documentId, documentDraft.authorId],
          set: {
            revisionId: revision.id,
            baseRevisionId,
            generation,
          },
        });
    }),
});
