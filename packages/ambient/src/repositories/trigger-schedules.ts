import { trigger, user } from "@avazal/db/schema";
import { nextSlot } from "@avazal/schema/ambient/triggers/schedule-slots";
import type { TriggerWhen } from "@avazal/schema/ambient/triggers/trigger";
import {
  and,
  asc,
  eq,
  inArray,
  isNull,
  lt,
  lte,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { Array as Arr, Duration, Effect, Either, Option } from "effect";
import { scheduleZone } from "../domain/triggers/schedule";
import type { TriggerDb } from "./trigger-reads";
import { decodeId } from "./trigger-rows";
import {
  type DueSlot,
  now,
  type Reschedule,
  type SlotAdvance,
  type SlotMove,
  scheduleOf,
  slotValues,
  unleasedFuture,
} from "./trigger-slots";

const CLAIM_LEASE = Duration.minutes(2);

export const makeTriggerSchedules = (db: TriggerDb) => {
  const ownerZone = (userId: string) =>
    Effect.promise(() =>
      db
        .select({ timeZone: user.timeZone })
        .from(user)
        .where(eq(user.id, userId))
    ).pipe(Effect.flatMap((rows) => scheduleZone(rows[0]?.timeZone ?? null)));

  const firstSlot = (ownerUserId: string, when: TriggerWhen) =>
    when._tag === "Message"
      ? Effect.succeed(null)
      : Effect.all([ownerZone(ownerUserId), now]).pipe(
          Effect.flatMap(([zone, at]) =>
            Either.match(nextSlot(when, zone, at), {
              onLeft: (error) =>
                Effect.logWarning("schedule has no next slot").pipe(
                  Effect.annotateLogs({ reason: error.message }),
                  Effect.as(null)
                ),
              onRight: (slot) => Effect.succeed(slot),
            })
          )
        );

  const moveSlots = (moves: readonly SlotMove[], guard: SQL) =>
    Arr.isNonEmptyReadonlyArray(moves)
      ? Effect.promise(() =>
          db.execute(
            sql`update ${trigger} set next_run_at = v.next, lease_until = null from (values ${slotValues(moves)}) as v(id, slot, next, native_revision) where (v.native_revision is null or ${trigger.revision} = v.native_revision) and ${trigger.id} = v.id and ${trigger.nextRunAt} = v.slot and ${guard}`
          )
        ).pipe(Effect.map((result) => result.rowCount ?? 0))
      : Effect.succeed(0);

  const unschedule = (
    rows: readonly { readonly id: string; readonly organizationId: string }[]
  ) =>
    Arr.isNonEmptyReadonlyArray(rows)
      ? Effect.promise(() =>
          db
            .update(trigger)
            .set({ nextRunAt: null, leaseUntil: null })
            .where(
              inArray(
                trigger.id,
                rows.map(({ id }) => id)
              )
            )
        ).pipe(
          Effect.zipRight(
            Effect.forEach(
              rows,
              ({ id, organizationId }) =>
                Effect.logWarning("schedule unreadable, no further slots").pipe(
                  Effect.annotateLogs({ triggerId: id, organizationId })
                ),
              { discard: true }
            )
          )
        )
      : Effect.void;

  const claimDue = Effect.fn("TriggerStore.claimDue")(function* (
    limit: number
  ) {
    const at = yield* now;
    const due = db.$with("due").as(
      db
        .select({ id: trigger.id })
        .from(trigger)
        .where(
          and(
            eq(trigger.kind, "schedule"),
            eq(trigger.enabled, true),
            lte(trigger.nextRunAt, at),
            or(isNull(trigger.leaseUntil), lt(trigger.leaseUntil, at)),
            or(isNull(trigger.pausedReason), lte(trigger.pausedUntil, at))
          )
        )
        .orderBy(asc(trigger.nextRunAt))
        .limit(limit)
        .for("update", { skipLocked: true })
    );
    const rows = yield* Effect.promise(() =>
      db
        .with(due)
        .update(trigger)
        .set({
          leaseUntil: new Date(at.getTime() + Duration.toMillis(CLAIM_LEASE)),
        })
        .where(inArray(trigger.id, db.select({ id: due.id }).from(due)))
        .returning({
          id: trigger.id,
          organizationId: trigger.organizationId,
          ownerId: trigger.ownerUserId,
          schedule: trigger.schedule,
          agentKind: trigger.agentKind,
          nativeSlack: trigger.nativeSlack,
          revision: trigger.revision,
          slot: trigger.nextRunAt,
          timeZone: sql<
            string | null
          >`(select ${user.timeZone} from ${user} where ${user.id} = ${trigger.ownerUserId})`,
        })
    );
    const [broken, claimed] = Arr.partitionMap(rows, (row) =>
      Option.all({
        schedule: scheduleOf(row.schedule),
        slot: Option.fromNullable(row.slot),
      }).pipe(
        Option.map(
          ({ schedule, slot }): DueSlot => ({
            id: decodeId(row.id),
            ...(row.agentKind === "avazal" && row.nativeSlack !== null
              ? { nativeRevision: row.revision }
              : {}),
            organizationId: row.organizationId,
            ownerId: row.ownerId,
            schedule,
            slot,
            timeZone: row.timeZone,
          })
        ),
        Either.fromOption(() => row)
      )
    );
    yield* unschedule(broken);
    return claimed;
  });

  const planReschedule = Effect.fn("TriggerStore.planReschedule")(function* (
    userId: string
  ) {
    const zone = yield* ownerZone(userId);
    const at = yield* now;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          id: trigger.id,
          schedule: trigger.schedule,
          slot: trigger.nextRunAt,
        })
        .from(trigger)
        .where(
          and(
            eq(trigger.ownerUserId, userId),
            eq(trigger.kind, "schedule"),
            eq(trigger.enabled, true),
            unleasedFuture(at)
          )
        )
    );
    const moves = Arr.filterMap(rows, ({ id, schedule, slot }) =>
      Option.all({
        from: Option.fromNullable(slot),
        to: Option.flatMap(scheduleOf(schedule), (when) =>
          Either.getRight(nextSlot(when, zone, at))
        ),
      }).pipe(
        Option.filter(({ from, to }) => from.getTime() !== to.getTime()),
        Option.map(({ from, to }): SlotMove => ({ id, from, to }))
      )
    );
    return { at, moves };
  });

  const applyReschedule = ({ at, moves }: Reschedule) =>
    moveSlots(moves, unleasedFuture(at)).pipe(
      Effect.withSpan("TriggerStore.applyReschedule")
    );

  const reschedule = (userId: string) =>
    Effect.flatMap(planReschedule(userId), applyReschedule).pipe(
      Effect.withSpan("TriggerStore.reschedule")
    );

  const advance = (slots: readonly SlotAdvance[]) =>
    moveSlots(
      slots.map(({ id, slot, next, nativeRevision }) => ({
        id,
        from: slot,
        to: next,
        nativeRevision,
      })),
      sql`true`
    ).pipe(Effect.withSpan("TriggerStore.advance"));

  return {
    advance,
    applyReschedule,
    claimDue,
    firstSlot,
    planReschedule,
    reschedule,
  };
};

export type TriggerSchedules = ReturnType<typeof makeTriggerSchedules>;
