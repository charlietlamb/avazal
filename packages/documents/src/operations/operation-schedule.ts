import { documentSyncOperation } from "@avazal/db/schema";
import { and, eq, inArray, isNull, lt, notExists, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { DocumentDatabase } from "../repository";
import { activeStates } from "./operation-states";

const activeOperation = alias(
  documentSyncOperation,
  "active_document_operation"
);

export const dueOperations = (db: DocumentDatabase, now: Date) =>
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
    .limit(100);
