import type { Database } from "@avazal/db/client";
import { apikey } from "@avazal/db/schema";
import { and, desc, eq } from "drizzle-orm";

type Db = typeof Database.Service;

const columns = {
  id: apikey.id,
  name: apikey.name,
  start: apikey.start,
  permissions: apikey.permissions,
  metadata: apikey.metadata,
  createdAt: apikey.createdAt,
  expiresAt: apikey.expiresAt,
  lastRequest: apikey.lastRequest,
};

export type AgentKeyRow = {
  readonly [K in keyof typeof columns]: (typeof columns)[K]["_"]["data"] | null;
};

export const keysOwnedBy = (db: Db, userId: string) =>
  db
    .select(columns)
    .from(apikey)
    .where(eq(apikey.referenceId, userId))
    .orderBy(desc(apikey.createdAt));

export const deleteOwnedKey = (db: Db, userId: string, keyId: string) =>
  db
    .delete(apikey)
    .where(and(eq(apikey.id, keyId), eq(apikey.referenceId, userId)))
    .returning({ id: apikey.id, metadata: apikey.metadata })
    .then(([row]) => row);
