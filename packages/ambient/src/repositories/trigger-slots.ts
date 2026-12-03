import { trigger } from "@avazal/db/schema";
import { ScheduleWhen } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { sql } from "drizzle-orm";
import { Clock, Effect, Option, Predicate, Schema } from "effect";

export interface DueSlot {
  readonly id: TriggerId;
  readonly organizationId: string;
  readonly ownerId: string;
  readonly schedule: ScheduleWhen;
  readonly slot: Date;
  readonly timeZone: string | null;
}

export interface SlotAdvance {
  readonly id: TriggerId;
  readonly next: Date | null;
  readonly slot: Date;
}

export interface SlotMove {
  readonly from: Date;
  readonly id: string;
  readonly to: Date | null;
}

export interface Reschedule {
  readonly at: Date;
  readonly moves: readonly SlotMove[];
}

const decodeSchedule = Schema.decodeUnknownOption(ScheduleWhen);

export const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

export const storedSchedule = (schedule: unknown) =>
  Predicate.isRecord(schedule)
    ? decodeSchedule({ ...schedule, _tag: "Schedule" })
    : Option.none();

export const onSchedule = sql`'schedule' = any(${trigger.sources})`;

export const unleasedFuture = (at: Date) => {
  const instant = sql`${at.toISOString()}::timestamptz`;
  return sql`${trigger.nextRunAt} > ${instant} and (${trigger.leaseUntil} is null or ${trigger.leaseUntil} < ${instant})`;
};

export const slotValues = (moves: readonly SlotMove[]) =>
  sql.join(
    moves.map(
      ({ id, from, to }) =>
        sql`(${id}, ${from.toISOString()}::timestamptz, ${to?.toISOString() ?? null}::timestamptz)`
    ),
    sql`, `
  );
