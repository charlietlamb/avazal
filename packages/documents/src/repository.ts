import { advisoryXactLock } from "@avazal/db/advisory-lock";
import type { Database } from "@avazal/db/client";
import {
  documentBinding,
  documentDraft,
  documentRevision,
  fileNode,
} from "@avazal/db/schema";
import {
  DocumentConflict,
  DocumentInvalid,
  DocumentNotFound,
} from "@avazal/schema/documents/documents";
import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { requireParent } from "./sources/folder-ancestry";

export type DocumentDatabase = typeof Database.Service;
export type DocumentTransaction = Parameters<
  Parameters<DocumentDatabase["transaction"]>[0]
>[0];
export type NodeRow = typeof fileNode.$inferSelect;
export type RevisionRow = typeof documentRevision.$inferSelect;
export const nodeWhere = (org: string, id: string) =>
  and(
    eq(fileNode.organizationId, org),
    eq(fileNode.id, id),
    isNull(fileNode.archivedAt)
  );
export const lockOrganization = (tx: DocumentTransaction, org: string) =>
  advisoryXactLock(tx, `documents:${org}`, "hashtextextended");
export const requireNode = async (
  db: DocumentDatabase | DocumentTransaction,
  org: string,
  id: string
) => {
  const [row] = await db.select().from(fileNode).where(nodeWhere(org, id));
  if (!row) {
    throw new DocumentNotFound();
  }
  return row;
};
export const makeDocumentRepository = (db: DocumentDatabase) => ({
  list: (org: string) =>
    db
      .select()
      .from(fileNode)
      .where(
        and(eq(fileNode.organizationId, org), isNull(fileNode.archivedAt))
      ),
  node: (org: string, id: string) => requireNode(db, org, id),
  blank: async (org: string, authorId: string) =>
    new Set(
      (
        await db
          .select({ id: fileNode.id })
          .from(fileNode)
          .innerJoin(
            documentRevision,
            and(
              eq(documentRevision.id, fileNode.revisionId),
              eq(documentRevision.organizationId, org)
            )
          )
          .leftJoin(
            documentDraft,
            and(
              eq(documentDraft.documentId, fileNode.id),
              eq(documentDraft.authorId, authorId)
            )
          )
          .where(
            and(
              eq(fileNode.organizationId, org),
              eq(documentRevision.bytes, 0),
              isNull(documentDraft.documentId)
            )
          )
      ).map((row) => row.id)
    ),
  revision: async (org: string, id: string, revisionId: string) => {
    const [row] = await db
      .select()
      .from(documentRevision)
      .where(
        and(
          eq(documentRevision.organizationId, org),
          eq(documentRevision.documentId, id),
          eq(documentRevision.id, revisionId)
        )
      );
    if (!row) {
      throw new DocumentNotFound();
    }
    return row;
  },
  history: (org: string, id: string) =>
    db
      .select()
      .from(documentRevision)
      .where(
        and(
          eq(documentRevision.organizationId, org),
          eq(documentRevision.documentId, id),
          ne(documentRevision.origin, "draft")
        )
      )
      .orderBy(desc(documentRevision.createdAt), desc(documentRevision.id)),
  draft: async (org: string, id: string, authorId: string) =>
    (
      await db
        .select()
        .from(documentDraft)
        .where(
          and(
            eq(documentDraft.organizationId, org),
            eq(documentDraft.documentId, id),
            eq(documentDraft.authorId, authorId)
          )
        )
    )[0],
  bindings: (org: string) =>
    db
      .select()
      .from(documentBinding)
      .where(eq(documentBinding.organizationId, org)),
  binding: async (org: string, id: string) =>
    (
      await db
        .select()
        .from(documentBinding)
        .where(
          and(
            eq(documentBinding.organizationId, org),
            eq(documentBinding.documentId, id)
          )
        )
    )[0],
  create: (
    node: typeof fileNode.$inferInsert,
    revision: typeof documentRevision.$inferInsert | null
  ) =>
    db.transaction(async (tx) => {
      await lockOrganization(tx, node.organizationId);
      await requireParent(tx, node.organizationId, node.parentId ?? null);
      const [created] = await tx.insert(fileNode).values(node).returning();
      if (revision) {
        await tx.insert(documentRevision).values(revision);
      }
      if (!created) {
        throw new DocumentNotFound();
      }
      return created;
    }),
  move: (
    org: string,
    id: string,
    parentId: string | null,
    name: Uint8Array,
    version: number,
    now: Date
  ) =>
    db.transaction(async (tx) => {
      await lockOrganization(tx, org);
      const row = await requireNode(tx, org, id);
      if (row.version !== version) {
        throw new DocumentConflict({ reason: "File changed before this move" });
      }
      await requireParent(tx, org, parentId, id);
      const [moved] = await tx
        .update(fileNode)
        .set({ parentId, name, version: version + 1, updatedAt: now })
        .where(nodeWhere(org, id))
        .returning();
      if (!moved) {
        throw new DocumentNotFound();
      }
      return moved;
    }),
  archive: (org: string, id: string, version: number, now: Date) =>
    db.transaction(async (tx) => {
      await lockOrganization(tx, org);
      const row = await requireNode(tx, org, id);
      if (row.version !== version) {
        throw new DocumentConflict({ reason: "File changed before archiving" });
      }
      const [binding] = await tx
        .select({ id: documentBinding.documentId })
        .from(documentBinding)
        .where(eq(documentBinding.documentId, id));
      if (binding) {
        throw new DocumentInvalid({
          reason:
            "Connected documents cannot be archived; manage them in their source",
        });
      }
      const [child] = await tx
        .select({ id: fileNode.id })
        .from(fileNode)
        .where(
          and(
            eq(fileNode.organizationId, org),
            eq(fileNode.parentId, id),
            isNull(fileNode.archivedAt)
          )
        )
        .limit(1);
      if (child) {
        throw new DocumentInvalid({
          reason: "Move or archive the folder's contents first",
        });
      }
      await tx
        .update(fileNode)
        .set({ archivedAt: now, updatedAt: now, version: version + 1 })
        .where(nodeWhere(org, id));
    }),
});
