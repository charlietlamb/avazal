import {
  documentBinding,
  documentRevision,
  documentSyncOperation,
  fileNode,
} from "@avazal/db/schema";
import { DocumentNotFound } from "@avazal/schema/documents/documents";
import type { DocumentSourceRef } from "@avazal/schema/documents/sync";
import { and, eq, inArray, lte, notExists, sql } from "drizzle-orm";
import { activeStates } from "../operations/operation-states";
import {
  type DocumentDatabase,
  lockOrganization,
  requireNode,
} from "../repository";
export type BindingRow = typeof documentBinding.$inferSelect;
export type OperationRow = typeof documentSyncOperation.$inferSelect;
export type RevisionInsert = typeof documentRevision.$inferInsert;
const idle = (db: DocumentDatabase) =>
  notExists(
    db
      .select({ id: documentSyncOperation.id })
      .from(documentSyncOperation)
      .where(
        and(
          eq(documentSyncOperation.documentId, documentBinding.documentId),
          inArray(documentSyncOperation.state, activeStates)
        )
      )
  );

const refreshDue =
  sql<Date>`coalesce(${documentBinding.refreshedAt} + least(greatest(coalesce(${documentBinding.refreshedAt} - ${documentBinding.unavailableAt}, interval '0'), interval '6 hours'), interval '7 days'), to_timestamp(0))`.mapWith(
    documentBinding.refreshedAt
  );

export const makeSyncRepository = (db: DocumentDatabase) => ({
  find: async (org: string, source: DocumentSourceRef) =>
    (
      await db
        .select()
        .from(documentBinding)
        .where(
          and(
            eq(documentBinding.organizationId, org),
            eq(documentBinding.provider, source.provider),
            eq(documentBinding.remoteWorkspaceId, source.remoteWorkspaceId),
            eq(documentBinding.remoteObjectId, source.remoteObjectId)
          )
        )
    )[0],
  forSource: (workspaceId: string, remoteObjectId: string) =>
    db
      .select()
      .from(documentBinding)
      .where(
        and(
          eq(documentBinding.workspaceId, workspaceId),
          eq(documentBinding.remoteObjectId, remoteObjectId),
          idle(db)
        )
      )
      .limit(100),
  claimStale: (now: Date) =>
    db
      .update(documentBinding)
      .set({ refreshedAt: now })
      .where(
        inArray(
          documentBinding.documentId,
          db
            .select({ id: documentBinding.documentId })
            .from(documentBinding)
            .where(and(lte(refreshDue, now), idle(db)))
            .orderBy(refreshDue, documentBinding.documentId)
            .limit(32)
            .for("update", { skipLocked: true })
        )
      )
      .returning(),
  nextStaleAt: async () => {
    const [row] = await db
      .select({
        at: sql`min(${refreshDue})`.mapWith(documentBinding.refreshedAt),
      })
      .from(documentBinding)
      .where(idle(db));
    return row?.at ?? null;
  },
  unavailable: (binding: BindingRow, now: Date) =>
    db
      .update(documentBinding)
      .set({
        refreshedAt: now,
        unavailableAt: sql`coalesce(${documentBinding.unavailableAt}, ${now})`,
      })
      .where(eq(documentBinding.documentId, binding.documentId)),
  binding: async (org: string, id: string) => {
    await requireNode(db, org, id);
    const [binding] = await db
      .select()
      .from(documentBinding)
      .where(
        and(
          eq(documentBinding.organizationId, org),
          eq(documentBinding.documentId, id)
        )
      );
    if (!binding) {
      throw new DocumentNotFound();
    }
    return binding;
  },
  connect: (
    node: typeof fileNode.$inferInsert,
    revision: RevisionInsert,
    source: DocumentSourceRef
  ) =>
    db.transaction(async (tx) => {
      await lockOrganization(tx, node.organizationId);
      const [existing] = await tx
        .select()
        .from(documentBinding)
        .where(
          and(
            eq(documentBinding.organizationId, node.organizationId),
            eq(documentBinding.provider, source.provider),
            eq(documentBinding.remoteWorkspaceId, source.remoteWorkspaceId),
            eq(documentBinding.remoteObjectId, source.remoteObjectId)
          )
        );
      if (existing) {
        await requireNode(tx, node.organizationId, existing.documentId);
        return existing.documentId;
      }
      await tx.insert(fileNode).values(node);
      await tx.insert(documentRevision).values(revision);
      await tx.insert(documentBinding).values({
        ...source,
        actorId: revision.actorId,
        documentId: node.id,
        organizationId: node.organizationId,
        baseRevisionId: revision.id,
        refreshedAt: revision.createdAt,
      });
      return node.id;
    }),
  import: (binding: BindingRow, revision: RevisionInsert | null, now: Date) =>
    db.transaction(async (tx) => {
      await lockOrganization(tx, binding.organizationId);
      const node = await requireNode(
        tx,
        binding.organizationId,
        binding.documentId
      );
      const [current] = await tx
        .select()
        .from(documentBinding)
        .where(eq(documentBinding.documentId, binding.documentId));
      const [active] = await tx
        .select({ id: documentSyncOperation.id })
        .from(documentSyncOperation)
        .where(
          and(
            eq(documentSyncOperation.documentId, binding.documentId),
            inArray(documentSyncOperation.state, activeStates)
          )
        )
        .limit(1);
      if (
        !current ||
        current.baseRevisionId !== binding.baseRevisionId ||
        active
      ) {
        return;
      }
      if (revision) {
        await tx.insert(documentRevision).values(revision);
        await tx
          .update(fileNode)
          .set({
            revisionId: revision.id,
            version: node.version + 1,
            updatedAt: now,
          })
          .where(eq(fileNode.id, node.id));
      }
      await tx
        .update(documentBinding)
        .set({
          baseRevisionId: revision?.id ?? binding.baseRevisionId,
          refreshedAt: now,
          unavailableAt: null,
        })
        .where(eq(documentBinding.documentId, binding.documentId));
    }),
});
