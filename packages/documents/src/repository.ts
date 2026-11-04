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
} from "@avazal/schema/documents";
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";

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
  tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`documents:${org}`}, 0))`
  );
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
interface AncestorRow extends Record<string, unknown> {
  readonly archived: boolean;
  readonly id: string;
  readonly kind: string;
  readonly looped: boolean;
}
const ancestors = (tx: DocumentTransaction, org: string, parentId: string) =>
  tx.execute<AncestorRow>(sql`
    with recursive chain(id, kind, parent_id, archived, depth) as (
      select id, kind, parent_id, archived_at is not null, 0
      from ${fileNode}
      where organization_id = ${org} and id = ${parentId}
      union all
      select node.id, node.kind, node.parent_id, node.archived_at is not null, chain.depth + 1
      from ${fileNode} node
      join chain on node.id = chain.parent_id and node.organization_id = ${org}
    ) cycle id set looped using path
    select id, kind, archived, looped from chain order by depth
  `);
const requireParent = async (
  tx: DocumentTransaction,
  org: string,
  parentId: string | null,
  movingId?: string
) => {
  if (parentId === null) {
    return;
  }
  const { rows } = await ancestors(tx, org, parentId);
  if (rows.length === 0) {
    throw new DocumentNotFound();
  }
  for (const row of rows) {
    if (row.id === movingId || row.looped) {
      throw new DocumentInvalid({
        reason: "Folders cannot contain themselves",
      });
    }
    if (row.archived) {
      throw new DocumentNotFound();
    }
    if (row.kind !== "folder") {
      throw new DocumentInvalid({ reason: "Parent must be a folder" });
    }
  }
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
