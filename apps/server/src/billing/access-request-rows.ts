import type { Database } from "@avazal/db/client";
import { accessRequest, user } from "@avazal/db/schema";
import { AccessRequest } from "@avazal/schema/access/requests";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";

type Db = typeof Database.Service;
export type AccessRequestRow = typeof accessRequest.$inferSelect;
export type NewAccessRequest = Omit<AccessRequestRow, "status" | "reviewedAt">;

const decodeRequest = Schema.decodeUnknown(AccessRequest);

export const toAccessRequest = (row: AccessRequestRow) =>
  decodeRequest({
    id: row.id,
    email: row.email,
    status: row.status,
    referrerUserId: row.referrerUserId ?? undefined,
    sourceObjectId: row.sourceObjectId ?? undefined,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString(),
  }).pipe(Effect.orDie);

export const upsertRequest = async (db: Db, values: NewAccessRequest) => {
  const [row] = await db
    .insert(accessRequest)
    .values(values)
    .onConflictDoUpdate({
      target: [accessRequest.organizationId, accessRequest.userId],
      set: {
        email: values.email,
        referrerUserId: sql`coalesce(excluded.referrer_user_id, ${accessRequest.referrerUserId})`,
        sourceObjectId: sql`coalesce(excluded.source_object_id, ${accessRequest.sourceObjectId})`,
      },
    })
    .returning();
  return row;
};

export const referrerOf = async (db: Db, userId: string) => {
  const [row] = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(eq(user.id, userId));
  return row;
};

export const latestRequest = async (db: Db, userId: string) => {
  const [row] = await db
    .select()
    .from(accessRequest)
    .where(eq(accessRequest.userId, userId))
    .orderBy(desc(accessRequest.createdAt))
    .limit(1);
  return row;
};

export const requestById = async (db: Db, id: string) => {
  const [row] = await db
    .select()
    .from(accessRequest)
    .where(eq(accessRequest.id, id));
  return row;
};

export interface PendingRequest {
  readonly createdAt: Date;
  readonly email: string;
  readonly id: string;
  readonly organizationId: string | null;
  readonly referrerEmail: string | null;
  readonly sourceObjectId: string | null;
}

export const pendingRequests = (db: Db): Promise<readonly PendingRequest[]> =>
  db
    .select({
      id: accessRequest.id,
      email: accessRequest.email,
      organizationId: accessRequest.organizationId,
      referrerEmail: user.email,
      sourceObjectId: accessRequest.sourceObjectId,
      createdAt: accessRequest.createdAt,
    })
    .from(accessRequest)
    .leftJoin(user, eq(user.id, accessRequest.referrerUserId))
    .where(eq(accessRequest.status, "pending"))
    .orderBy(asc(accessRequest.createdAt));

export const markApproved = async (db: Db, id: string, reviewedAt: Date) => {
  await db
    .update(accessRequest)
    .set({ status: "approved", reviewedAt })
    .where(and(eq(accessRequest.id, id), eq(accessRequest.status, "pending")));
  return requestById(db, id);
};

export const claimRequest = (db: Db, id: string, organizationId: string) =>
  db
    .update(accessRequest)
    .set({ organizationId })
    .where(and(eq(accessRequest.id, id), isNull(accessRequest.organizationId)));
