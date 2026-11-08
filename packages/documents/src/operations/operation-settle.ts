import {
  documentBinding,
  documentDraft,
  documentRevision,
  documentSyncOperation,
  fileNode,
} from "@avazal/db/schema";
import { and, eq, gt } from "drizzle-orm";
import {
  type DocumentDatabase,
  type DocumentTransaction,
  lockOrganization,
  requireNode,
} from "../repository";
import type { OperationRow, RevisionInsert } from "../sync/sync-repository";
import { type SettleState, sourcesOf } from "./operation-states";

export const matching = (op: OperationRow) =>
  and(
    eq(documentSyncOperation.id, op.id),
    eq(documentSyncOperation.fence, op.fence)
  );
export interface FinishOptions {
  readonly rebase?: boolean;
  readonly replaced?: RevisionInsert;
}

const rebaseLater = async (
  tx: DocumentTransaction,
  op: OperationRow,
  documentId: string,
  revisionId: string
) => {
  await tx
    .update(documentSyncOperation)
    .set({ baseRevisionId: revisionId })
    .where(
      and(
        eq(documentSyncOperation.documentId, documentId),
        eq(documentSyncOperation.actorId, op.actorId),
        eq(documentSyncOperation.baseRevisionId, op.baseRevisionId),
        eq(documentSyncOperation.state, "queued"),
        gt(documentSyncOperation.draftGeneration, op.draftGeneration)
      )
    );
  await tx
    .update(documentDraft)
    .set({ baseRevisionId: revisionId })
    .where(
      and(
        eq(documentDraft.documentId, documentId),
        eq(documentDraft.authorId, op.actorId),
        eq(documentDraft.baseRevisionId, op.baseRevisionId),
        gt(documentDraft.generation, op.draftGeneration)
      )
    );
};

export const settleOperation = (
  db: DocumentDatabase,
  op: OperationRow,
  revision: RevisionInsert,
  now: Date,
  outcome: SettleState = "verified",
  { rebase = true, replaced }: FinishOptions = {}
) =>
  db.transaction(async (tx) => {
    await lockOrganization(tx, op.organizationId);
    const [current] = await tx
      .select()
      .from(documentSyncOperation)
      .where(matching(op));
    if (!(current && sourcesOf(outcome).includes(current.state))) {
      return;
    }
    const node = await requireNode(tx, op.organizationId, op.documentId);
    await tx.insert(documentRevision).values(revision);
    if (replaced) {
      await tx.insert(documentRevision).values(replaced);
    }
    if (outcome === "verified") {
      if (rebase) {
        await rebaseLater(tx, op, node.id, revision.id);
      }
      await tx
        .update(fileNode)
        .set({
          revisionId: revision.id,
          version: node.version + 1,
          updatedAt: now,
        })
        .where(eq(fileNode.id, node.id));
      await tx
        .update(documentBinding)
        .set({ baseRevisionId: revision.id, refreshedAt: now })
        .where(eq(documentBinding.documentId, node.id));
      await tx
        .delete(documentDraft)
        .where(
          and(
            eq(documentDraft.documentId, node.id),
            eq(documentDraft.authorId, op.actorId),
            eq(documentDraft.generation, op.draftGeneration),
            eq(documentDraft.revisionId, op.revisionId)
          )
        );
    }
    await tx
      .update(documentSyncOperation)
      .set({
        state: outcome,
        leaseUntil: null,
        updatedAt: now,
        replacedRevisionId: replaced?.id ?? null,
      })
      .where(matching(op));
  });
