import type { Database } from "@avazal/db/client";
import { apikey } from "@avazal/db/schema";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { Agent, OrganizationId } from "@avazal/schema/principal";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Option, Schema } from "effect";

type Db = typeof Database.Service;

const commonMetadata = {
  identityId: Agent.fields.identityId,
  sessionId: Schema.optional(Schema.NonEmptyTrimmedString),
};
const StandardKeyMetadata = Schema.Struct({
  ...commonMetadata,
  organizationId: OrganizationId,
  runId: Schema.optional(AgentRunId),
  purpose: Schema.optional(Schema.Never),
});
const ApprovalKeyMetadata = Schema.Struct({
  ...commonMetadata,
  approvalOrganizationId: OrganizationId,
  runId: AgentRunId,
  purpose: Schema.Literal("approval"),
}).pipe(Schema.rename({ approvalOrganizationId: "organizationId" }));
const KeyMetadata = Schema.Union(StandardKeyMetadata, ApprovalKeyMetadata);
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

type Metadata = typeof KeyMetadata.Type;

const deleteKeysWhere = async (
  db: Db,
  userId: string,
  matches: (metadata: Metadata) => boolean
) => {
  const ids = (await keysOwnedBy(db, userId))
    .filter((row) => Option.exists(decodeMetadata(row.metadata), matches))
    .flatMap((row) => (row.id === null ? [] : [row.id]));
  if (ids.length > 0) {
    await db
      .delete(apikey)
      .where(and(eq(apikey.referenceId, userId), inArray(apikey.id, ids)));
  }
};

export const deleteSessionKeys = (db: Db, userId: string, sessionId: string) =>
  deleteKeysWhere(db, userId, (found) => found.sessionId === sessionId);

export const deleteOrganizationKeys = (
  db: Db,
  userId: string,
  organizationId: string
) =>
  deleteKeysWhere(
    db,
    userId,
    (found) => found.organizationId === organizationId
  );
