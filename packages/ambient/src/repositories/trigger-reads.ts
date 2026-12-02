import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { member as orgMember, trigger, user } from "@avazal/db/schema";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { and, asc, eq, getTableColumns, or, type SQL } from "drizzle-orm";
import { Array as Arr, type Context, Effect } from "effect";
import { SealedTriggers } from "./sealed-rows";
import {
  lastRunAt,
  ownerOf,
  type StoredTrigger,
  type TriggerRow,
  viewOf,
} from "./trigger-rows";
import { now } from "./trigger-slots";

export type TriggerDb = Context.Tag.Service<typeof Database>;
export type TriggerSealing = Context.Tag.Service<typeof SealedTables>;

export const inOrg = (organizationId: string, id: TriggerId) =>
  and(eq(trigger.organizationId, organizationId), eq(trigger.id, id));

export const visibleTo = (userId: string) =>
  or(eq(trigger.scope, "team"), eq(trigger.ownerUserId, userId));

export const makeTriggerReads = (db: TriggerDb, sealed: TriggerSealing) => {
  const stored = (where: SQL | undefined) =>
    Effect.promise(() =>
      db
        .select({
          ...getTableColumns(trigger),
          lastRunAt,
          ownerMemberId: orgMember.id,
          ownerRole: orgMember.role,
          ownerTimeZone: user.timeZone,
        })
        .from(trigger)
        .leftJoin(user, eq(user.id, trigger.ownerUserId))
        .leftJoin(
          orgMember,
          and(
            eq(orgMember.organizationId, trigger.organizationId),
            eq(orgMember.userId, trigger.ownerUserId)
          )
        )
        .where(where)
        .orderBy(asc(trigger.createdAt))
    ).pipe(
      Effect.flatMap((rows) => sealed.open(SealedTriggers, rows)),
      Effect.zipWith(now, (rows, at) =>
        rows.map(
          (row: TriggerRow): StoredTrigger => ({
            trigger: viewOf(row, at),
            owner: ownerOf(row),
            enabledAt: row.enabledAt,
            revision: row.revision,
            organizationId: row.organizationId,
            ownerTimeZone: row.ownerTimeZone,
          })
        )
      )
    );

  const select = (organizationId: string, where: SQL | undefined) =>
    Effect.map(
      stored(and(eq(trigger.organizationId, organizationId), where)),
      Arr.map((row) => row.trigger)
    );

  const one = (organizationId: string, id: TriggerId) =>
    Effect.map(select(organizationId, eq(trigger.id, id)), Arr.head);

  return { one, select, stored };
};

export type TriggerReads = ReturnType<typeof makeTriggerReads>;
