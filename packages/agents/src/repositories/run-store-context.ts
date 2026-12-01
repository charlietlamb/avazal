import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { agentRun } from "@avazal/db/schema";
import { and, eq, type SQL } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { Array as Arr, Clock, Duration, Effect } from "effect";

export type RunDb = (typeof Database)["Service"];
export type RunTx = Parameters<Parameters<RunDb["transaction"]>[0]>[0];

export const ownedBy = ({
  organizationId,
  userId,
}: {
  readonly organizationId: string;
  readonly userId: string;
}) =>
  and(
    eq(agentRun.organizationId, organizationId),
    eq(agentRun.requesterUserId, userId)
  );

export const linkedTo = (
  organizationId: string,
  harness: string,
  externalId: string
) =>
  and(
    eq(agentRun.organizationId, organizationId),
    eq(agentRun.harness, harness),
    eq(agentRun.externalId, externalId)
  );

export const makeStoreContext = (db: RunDb, sealed: SealedTablesShape) => {
  const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));
  const later = (lease: Duration.Duration) =>
    Effect.map(now, (at) => new Date(at.getTime() + Duration.toMillis(lease)));
  const patch = (
    set: PgUpdateSetSource<typeof agentRun>,
    where: SQL | undefined
  ) =>
    Effect.asVoid(
      Effect.promise(() => db.update(agentRun).set(set).where(where))
    );
  const patched = (
    set: PgUpdateSetSource<typeof agentRun>,
    where: SQL | undefined
  ) =>
    Effect.promise(() =>
      db.update(agentRun).set(set).where(where).returning({ id: agentRun.id })
    ).pipe(Effect.map(Arr.isNonEmptyReadonlyArray));
  return { db, sealed, now, later, patch, patched };
};

export type StoreContext = ReturnType<typeof makeStoreContext>;
