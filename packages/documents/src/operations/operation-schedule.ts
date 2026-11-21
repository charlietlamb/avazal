import { documentSyncOperation } from "@avazal/db/schema";
import { and, eq, inArray, isNull, lt, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { DocumentDatabase } from "../repository";
import { activeStates } from "./operation-states";

const activeOperation = alias(
  documentSyncOperation,
  "active_document_operation"
);

const queuedUnblocked = (db: DocumentDatabase) =>
  and(
    eq(documentSyncOperation.state, "queued"),
    notExists(
      db
        .select({ id: activeOperation.id })
        .from(activeOperation)
        .where(
          and(
            eq(activeOperation.documentId, documentSyncOperation.documentId),
            inArray(activeOperation.state, activeStates)
          )
        )
    )
  );

export const dueOperations = (db: DocumentDatabase, now: Date) =>
  db
    .select()
    .from(documentSyncOperation)
    .where(
      or(
        queuedUnblocked(db),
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
    .limit(100);

export const nextOperationDueAt = async (db: DocumentDatabase) => {
  const [row] = await db
    .select({
      at: sql`min(coalesce(case ${documentSyncOperation.state} when 'unknown' then ${documentSyncOperation.retryAt} when 'applying' then ${documentSyncOperation.leaseUntil} end, to_timestamp(0)))`.mapWith(
        documentSyncOperation.retryAt
      ),
    })
    .from(documentSyncOperation)
    .where(
      or(
        queuedUnblocked(db),
        inArray(documentSyncOperation.state, ["unknown", "applying"])
      )
    );
  return row?.at ?? null;
};
