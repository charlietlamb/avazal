import { trigger } from "@avazal/db/schema";
import { StoredRule } from "@avazal/schema/ambient/triggers/sources";
import type { ScheduleWhen } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { sql } from "drizzle-orm";
import { Clock, Effect, Option, Schema } from "effect";

export interface DueSlot {
  readonly id: TriggerId;
  readonly nativeRevision?: number;
  readonly organizationId: string;
  readonly ownerId: string;
  readonly schedule: ScheduleWhen;
  readonly slot: Date;
  readonly timeZone: string | null;
}

export interface SlotAdvance {
  readonly id: TriggerId;
  readonly nativeRevision?: number;
  readonly next: Date | null;
  readonly slot: Date;
}

export interface SlotMove {
  readonly from: Date;
  readonly id: string;
  readonly nativeRevision?: number;
  readonly to: Date | null;
}

export interface Reschedule {
  readonly at: Date;
  readonly moves: readonly SlotMove[];
}

const decodeStoredRule = Schema.decodeUnknownOption(StoredRule);

export const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

export const scheduleOf = (schedule: unknown) =>
  decodeStoredRule({ kind: "schedule", schedule }).pipe(
    Option.flatMap(({ when }) =>
      when._tag === "Schedule" ? Option.some(when) : Option.none()
    )
  );

export const unleasedFuture = (at: Date) => {
  const instant = sql`${at.toISOString()}::timestamptz`;
  return sql`${trigger.nextRunAt} > ${instant} and (${trigger.leaseUntil} is null or ${trigger.leaseUntil} < ${instant})`;
};

export const slotValues = (moves: readonly SlotMove[]) =>
  sql.join(
    moves.map(
      ({ id, from, to, nativeRevision }) =>
        sql`(${id}, ${from.toISOString()}::timestamptz, ${to?.toISOString() ?? null}::timestamptz, ${nativeRevision ?? null}::integer)`
    ),
    sql`, `
  );
