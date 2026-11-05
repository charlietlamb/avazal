import { createHash } from "node:crypto";
import {
  documentBinding,
  documentDraft,
  documentRevision,
  documentSyncOperation,
  fileNode,
} from "@avazal/db/schema";
import type { DocumentBodyWrite } from "@avazal/schema/document-sync";
import {
  DocumentConflict,
  DocumentNotFound,
  type DocumentOperationState,
} from "@avazal/schema/documents";
import {
  and,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  ne,
  notExists,
  or,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  activeStates,
  PUBLISH_LEASE_MS,
  resumableStates,
} from "./operation-states";
import {
  type DocumentDatabase,
  type DocumentTransaction,
  lockOrganization,
  requireNode,
} from "./repository";
import type { OperationRow, RevisionInsert } from "./sync-repository";

const activeOperation = alias(
  documentSyncOperation,
  "active_document_operation"
);

interface FinishOptions {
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

const matching = (op: OperationRow) =>
  and(
    eq(documentSyncOperation.id, op.id),
    eq(documentSyncOperation.fence, op.fence)
  );
export const makeOperationRepository = (db: DocumentDatabase) => ({
  get: async (id: string) => {
    const [op] = await db
      .select()
      .from(documentSyncOperation)
      .where(eq(documentSyncOperation.id, id));
    if (!op) {
      throw new DocumentNotFound();
    }
    return op;
  },
  freeze: (
    org: string,
    id: string,
    actorId: string,
    operationId: string,
    key: string,
    generation: number,
    bodyWrite: DocumentBodyWrite,
    now: Date
  ) =>
    db.transaction(async (tx) => {
      await lockOrganization(tx, org);
      await requireNode(tx, org, id);
      const keyDigest = createHash("sha256")
        .update(JSON.stringify([org, id, actorId, key]))
        .digest("hex");
      const [existing] = await tx
        .select()
        .from(documentSyncOperation)
        .where(
          and(
            eq(documentSyncOperation.documentId, id),
            eq(documentSyncOperation.actorId, actorId),
            eq(documentSyncOperation.idempotencyKey, keyDigest)
          )
        );
      if (existing) {
        if (
          existing.draftGeneration !== generation ||
          existing.bodyWrite !== bodyWrite
        ) {
          throw new DocumentConflict({
            reason: "Idempotency key was used for another publish",
          });
        }
        return existing;
      }
      const [uncertain] = await tx
        .select({ id: documentSyncOperation.id })
        .from(documentSyncOperation)
        .where(
          and(
            eq(documentSyncOperation.documentId, id),
            eq(documentSyncOperation.state, "unknown")
          )
        )
        .limit(1);
      if (uncertain) {
        throw new DocumentConflict({
          reason: "A previous publish has an unknown outcome and needs review",
        });
      }
      const [draft] = await tx
        .select()
        .from(documentDraft)
        .where(
          and(
            eq(documentDraft.documentId, id),
            eq(documentDraft.authorId, actorId)
          )
        );
      if (!draft || draft.generation !== generation) {
        throw new DocumentConflict({
          reason: "Draft changed before publishing",
        });
      }
      const [op] = await tx
        .insert(documentSyncOperation)
        .values({
          id: operationId,
          organizationId: org,
          documentId: id,
          actorId,
          idempotencyKey: keyDigest,
          state: "queued",
          revisionId: draft.revisionId,
          baseRevisionId: draft.baseRevisionId,
          draftGeneration: generation,
          bodyWrite,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!op) {
        throw new DocumentNotFound();
      }
      return op;
    }),
  claim: (op: OperationRow, now: Date) =>
    db.transaction(async (tx) => {
      await lockOrganization(tx, op.organizationId);
      await requireNode(tx, op.organizationId, op.documentId);
      const [busy] = await tx
        .select({ id: documentSyncOperation.id })
        .from(documentSyncOperation)
        .where(
          and(
            eq(documentSyncOperation.documentId, op.documentId),
            ne(documentSyncOperation.id, op.id),
            inArray(documentSyncOperation.state, activeStates)
          )
        )
        .limit(1);
      if (busy) {
        return null;
      }
      const [claimed] = await tx
        .update(documentSyncOperation)
        .set({
          state: "applying",
          fence: op.fence + 1,
          attempts: op.attempts + 1,
          leaseUntil: new Date(now.getTime() + PUBLISH_LEASE_MS),
          updatedAt: now,
        })
        .where(and(matching(op), eq(documentSyncOperation.state, "queued")))
        .returning();
      return claimed ?? null;
    }),
  mark: (op: OperationRow, state: DocumentOperationState, now: Date) =>
    db
      .update(documentSyncOperation)
      .set({
        state,
        updatedAt: now,
        leaseUntil: null,
        attempts:
          state === "unknown" && op.state === "unknown"
            ? op.attempts + 1
            : op.attempts,
        retryAt:
          state === "unknown"
            ? new Date(
                now.getTime() +
                  Math.min(
                    300_000,
                    30_000 * 2 ** Math.min(Math.max(op.attempts - 1, 0), 4)
                  )
              )
            : null,
      })
      .where(
        and(matching(op), inArray(documentSyncOperation.state, resumableStates))
      ),
  plan: (op: OperationRow, planKey: string, now: Date) =>
    db
      .update(documentSyncOperation)
      .set({ planKey, updatedAt: now })
      .where(and(matching(op), eq(documentSyncOperation.state, "applying"))),
  step: (op: OperationRow, nextStep: number, now: Date) =>
    db
      .update(documentSyncOperation)
      .set({
        nextStep,
        updatedAt: now,
        leaseUntil: new Date(now.getTime() + PUBLISH_LEASE_MS),
      })
      .where(and(matching(op), eq(documentSyncOperation.state, "applying"))),
  finish: (
    op: OperationRow,
    revision: RevisionInsert,
    now: Date,
    outcome: "verified" | "conflict" = "verified",
    { rebase = true, replaced }: FinishOptions = {}
  ) =>
    db.transaction(async (tx) => {
      await lockOrganization(tx, op.organizationId);
      const [current] = await tx
        .select()
        .from(documentSyncOperation)
        .where(matching(op));
      if (!(current && activeStates.includes(current.state))) {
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
    }),
  due: (now: Date) =>
    db
      .select()
      .from(documentSyncOperation)
      .where(
        or(
          and(
            eq(documentSyncOperation.state, "queued"),
            notExists(
              db
                .select({ id: activeOperation.id })
                .from(activeOperation)
                .where(
                  and(
                    eq(
                      activeOperation.documentId,
                      documentSyncOperation.documentId
                    ),
                    inArray(activeOperation.state, activeStates)
                  )
                )
            )
          ),
          and(
            eq(documentSyncOperation.state, "unknown"),
            or(
              isNull(documentSyncOperation.retryAt),
              lt(documentSyncOperation.retryAt, now)
            )
          ),
          and(
            eq(documentSyncOperation.state, "applying"),
            lt(documentSyncOperation.leaseUntil, now)
          )
        )
      )
      .orderBy(documentSyncOperation.updatedAt, documentSyncOperation.id)
      .limit(100),
});
