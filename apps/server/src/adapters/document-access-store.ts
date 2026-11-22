import { Database } from "@avazal/db/client";
import { documentAccessConfirmation } from "@avazal/db/schema";
import { and, eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import type { ConfirmationStore } from "./access-confirmations";

export interface DocumentAccessKey {
  readonly remoteObjectId: string;
  readonly userId: string;
  readonly workspaceId: string;
}

const table = documentAccessConfirmation;

const matching = (key: DocumentAccessKey) =>
  and(
    eq(table.userId, key.userId),
    eq(table.workspaceId, key.workspaceId),
    eq(table.remoteObjectId, key.remoteObjectId)
  );

export const documentAccessStore = Effect.map(
  Database,
  (db): ConfirmationStore<DocumentAccessKey> => ({
    confirmedAt: (key) =>
      Effect.promise(() =>
        db
          .select({ confirmedAt: table.confirmedAt })
          .from(table)
          .where(matching(key))
      ).pipe(
        Effect.map(([row]) => Option.fromNullable(row?.confirmedAt)),
        Effect.withSpan("DocumentAccessStore.confirmedAt")
      ),
    confirm: (key, at) =>
      Effect.promise(() =>
        db
          .insert(table)
          .values({ ...key, confirmedAt: at })
          .onConflictDoUpdate({
            target: [table.userId, table.workspaceId, table.remoteObjectId],
            set: { confirmedAt: at },
          })
      ).pipe(Effect.asVoid, Effect.withSpan("DocumentAccessStore.confirm")),
    forget: (key) =>
      Effect.promise(() => db.delete(table).where(matching(key))).pipe(
        Effect.asVoid,
        Effect.withSpan("DocumentAccessStore.forget")
      ),
  })
);
