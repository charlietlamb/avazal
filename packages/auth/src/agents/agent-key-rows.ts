import type { Database } from "@avazal/db/client";
import { apikey } from "@avazal/db/schema";
import { RunGrant } from "@avazal/schema/agents/runs/run-access";
import { OrganizationId } from "@avazal/schema/principal";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Option, Schema } from "effect";

type Db = typeof Database.Service;

const KeyMetadata = Schema.Struct({
  organizationId: OrganizationId,
  identityId: Schema.optional(Schema.NonEmptyTrimmedString),
  sessionId: Schema.optional(Schema.NonEmptyTrimmedString),
  run: Schema.optional(RunGrant),
});
const StoredMetadata = Schema.Union(KeyMetadata, Schema.parseJson(KeyMetadata));
export const decodeMetadata = Schema.decodeUnknownOption(StoredMetadata);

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

export const deleteOwnedKey = async (db: Db, userId: string, keyId: string) => {
  const [row] = await db
    .delete(apikey)
    .where(and(eq(apikey.id, keyId), eq(apikey.referenceId, userId)))
    .returning({ id: apikey.id, metadata: apikey.metadata });
  return row;
};

export const deleteSessionKeys = async (
  db: Db,
  userId: string,
  sessionId: string
) => {
  const ids = (await keysOwnedBy(db, userId))
    .filter((row) =>
      Option.exists(
        decodeMetadata(row.metadata),
        (found) => found.sessionId === sessionId
      )
    )
    .flatMap((row) => (row.id === null ? [] : [row.id]));
  if (ids.length > 0) {
    await db
      .delete(apikey)
      .where(and(eq(apikey.referenceId, userId), inArray(apikey.id, ids)));
  }
};

export const deleteRunKeys = async (db: Db, userId: string, runId: string) => {
  const ids = (await keysOwnedBy(db, userId))
    .filter((row) =>
      Option.exists(
        decodeMetadata(row.metadata),
        (found) => found.run?.runId === runId
      )
    )
    .flatMap((row) => (row.id === null ? [] : [row.id]));
  if (ids.length > 0) {
    await db
      .delete(apikey)
      .where(and(eq(apikey.referenceId, userId), inArray(apikey.id, ids)));
  }
};
