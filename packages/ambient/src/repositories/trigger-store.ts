import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  agentRun,
  member as orgMember,
  trigger,
  user,
} from "@avazal/db/schema";
import { parseOrganizationRole } from "@avazal/schema/access/org-permissions";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import { nextSlot } from "@avazal/schema/ambient/triggers/schedule-slots";
import { StoredRule } from "@avazal/schema/ambient/triggers/sources";
import {
  kindOf,
  PauseReason,
  pickOf,
  type ScheduleWhen,
  type Trigger,
  type TriggerAgent,
  type TriggerConditions,
  type TriggerDraft,
  TriggerScope,
  type TriggerWhen,
  WHEN_ROUTES,
  type WhenKind,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import { Member } from "@avazal/schema/principal";
import {
  and,
  asc,
  count,
  eq,
  getTableColumns,
  inArray,
  isNull,
  lt,
  lte,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Duration,
  Effect,
  Either,
  Layer,
  Option,
  Schema,
} from "effect";
import { scheduleZone } from "../domain/triggers/schedule";
import { SealedTriggers } from "./sealed-rows";

export const CLAIM_LEASE = Duration.minutes(2);

export interface DueSlot {
  readonly id: TriggerId;
  readonly organizationId: string;
  readonly schedule: ScheduleWhen;
  readonly slot: Date;
  readonly timeZone: string | null;
}

export interface SlotAdvance {
  readonly id: TriggerId;
  readonly next: Date | null;
  readonly slot: Date;
}

export interface TriggerStoreShape {
  readonly advance: (slots: readonly SlotAdvance[]) => Effect.Effect<number>;
  readonly applyReschedule: (plan: Reschedule) => Effect.Effect<number>;
  readonly claimDue: (limit: number) => Effect.Effect<readonly DueSlot[]>;
  readonly count: (organizationId: string) => Effect.Effect<number>;
  readonly enabledFor: (
    organizationId: string,
    kind: WhenKind
  ) => Effect.Effect<readonly Trigger[]>;
  readonly get: (
    organizationId: string,
    id: TriggerId
  ) => Effect.Effect<Option.Option<Trigger>>;
  readonly insert: (
    member: Member,
    draft: TriggerDraft,
    enabled?: boolean
  ) => Effect.Effect<Trigger>;
  readonly list: (member: Member) => Effect.Effect<readonly Trigger[]>;
  readonly load: (id: TriggerId) => Effect.Effect<Option.Option<StoredTrigger>>;
  readonly pause: (
    organizationId: string,
    id: TriggerId,
    reason: PauseReason,
    until: Date | null
  ) => Effect.Effect<Option.Option<Date>>;
  readonly planReschedule: (userId: string) => Effect.Effect<Reschedule>;
  readonly remove: (
    organizationId: string,
    id: TriggerId
  ) => Effect.Effect<void>;
  readonly repoint: (
    organizationId: string,
    id: TriggerId,
    agent: AgentPick
  ) => Effect.Effect<Option.Option<Trigger>>;
  readonly reschedule: (userId: string) => Effect.Effect<number>;
  readonly setEnabled: (
    organizationId: string,
    id: TriggerId,
    enabled: boolean
  ) => Effect.Effect<Option.Option<Trigger>>;
  readonly update: (
    organizationId: string,
    id: TriggerId,
    draft: TriggerDraft,
    enabled?: boolean
  ) => Effect.Effect<Option.Option<Trigger>>;
  readonly visible: (
    member: Member,
    id: TriggerId
  ) => Effect.Effect<Option.Option<Trigger>>;
}

export class TriggerStore extends Context.Tag("@avazal/ambient/TriggerStore")<
  TriggerStore,
  TriggerStoreShape
>() {}

export interface StoredTrigger {
  readonly enabledAt: Date | null;
  readonly organizationId: string;
  readonly owner: Option.Option<Member>;
  readonly ownerTimeZone: string | null;
  readonly trigger: Trigger;
}

interface TriggerRow
  extends Omit<typeof trigger.$inferSelect, "name" | "when" | "prompt"> {
  readonly lastRunAt: Date | null;
  readonly name: string;
  readonly ownerMemberId: string | null;
  readonly ownerRole: string | null;
  readonly ownerTimeZone: string | null;
  readonly prompt: string;
  readonly when: TriggerConditions | null;
}

const decodeMember = Schema.decodeUnknownOption(Member);

const ownerOf = (row: TriggerRow) =>
  row.ownerMemberId === null || row.ownerRole === null
    ? Option.none()
    : decodeMember({
        _tag: "Member",
        userId: row.ownerUserId,
        organizationId: row.organizationId,
        memberId: row.ownerMemberId,
        role: parseOrganizationRole(row.ownerRole),
      });

const decodeId = Schema.decodeUnknownSync(TriggerId);
const decodeScope = Schema.decodeUnknownSync(TriggerScope);
const decodeReason = Schema.decodeUnknownSync(PauseReason);
const decodeSensitivity = Schema.decodeUnknownSync(TriggerSensitivity);
const decodeRule = Schema.decodeUnknownSync(StoredRule);
const encodeRule = Schema.encodeSync(StoredRule);
const decodeConnectionId = Schema.decodeUnknownSync(AgentConnectionId);
const decodeStoredRule = Schema.decodeUnknownOption(StoredRule);

const scheduleOf = (schedule: unknown) =>
  decodeStoredRule({ kind: "schedule", schedule }).pipe(
    Option.flatMap(({ when }) =>
      when._tag === "Schedule" ? Option.some(when) : Option.none()
    )
  );

interface SlotMove {
  readonly from: Date;
  readonly id: string;
  readonly to: Date | null;
}

export interface Reschedule {
  readonly at: Date;
  readonly moves: readonly SlotMove[];
}

const unleasedFuture = (at: Date) => {
  const instant = sql`${at.toISOString()}::timestamptz`;
  return sql`${trigger.nextRunAt} > ${instant} and (${trigger.leaseUntil} is null or ${trigger.leaseUntil} < ${instant})`;
};

const slotValues = (moves: readonly SlotMove[]) =>
  sql.join(
    moves.map(
      ({ id, from, to }) =>
        sql`(${id}, ${from.toISOString()}::timestamptz, ${to?.toISOString() ?? null}::timestamptz)`
    ),
    sql`, `
  );

const agentOf = (row: TriggerRow): TriggerAgent | null => {
  if (row.agentKind === "avazal") {
    return { _tag: "Avazal" };
  }
  return row.connectionId === null
    ? null
    : {
        _tag: "Connected",
        connectionId: decodeConnectionId(row.connectionId),
        targetId: row.targetId,
      };
};

const ruleOf = ({ when, routes }: TriggerDraft) =>
  encodeRule({
    when,
    routes: routes ?? WHEN_ROUTES[kindOf(when)].defaultRoutes,
  });

const pauseOf = (row: TriggerRow, now: Date): Trigger["paused"] =>
  row.pausedReason === null ||
  (row.pausedUntil !== null && row.pausedUntil <= now)
    ? null
    : {
        reason: decodeReason(row.pausedReason),
        until: row.pausedUntil,
        since: row.notifiedAt ?? row.updatedAt,
      };

const viewOf = (row: TriggerRow, now: Date): Trigger => ({
  id: decodeId(row.id),
  name: row.name,
  scope: decodeScope(row.scope),
  ownerId: row.ownerUserId,
  ...decodeRule({
    kind: row.kind,
    when: row.when,
    schedule: row.schedule,
    routes: row.routes,
  }),
  agent: agentOf(row),
  prompt: row.prompt,
  sensitivity: decodeSensitivity(row.sensitivity),
  enabled: row.enabled,
  paused: pauseOf(row, now),
  lastRunAt: row.lastRunAt,
  suggested: row.enabledAt === null,
});

const lastRunAt =
  sql<Date | null>`(select max(${agentRun.createdAt}) from ${agentRun} where ${agentRun.organizationId} = ${trigger.organizationId} and ${agentRun.triggerId} = ${trigger.id})`.mapWith(
    agentRun.createdAt
  );

const resumed = { pausedReason: null, pausedUntil: null, notifiedAt: null };

export const TriggerStoreLive = Layer.effect(
  TriggerStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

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
            (row): StoredTrigger => ({
              trigger: viewOf(row, at),
              owner: ownerOf(row),
              enabledAt: row.enabledAt,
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

    const cells = (
      organizationId: string,
      id: TriggerId,
      draft: TriggerDraft
    ) => {
      const rule = ruleOf(draft);
      const pick = pickOf(draft.agent);
      return sealed
        .seal(SealedTriggers, [
          {
            id,
            organizationId,
            name: draft.name,
            when: rule.kind === "schedule" ? null : rule.when,
            prompt: draft.prompt,
          },
        ])
        .pipe(
          Effect.flatMap(Arr.head),
          Effect.orDieWith(() => new Error("sealing returned no row")),
          Effect.map((row) => ({
            ...row,
            scope: draft.scope,
            ...(draft.sensitivity === undefined
              ? {}
              : { sensitivity: draft.sensitivity }),
            kind: kindOf(draft.when),
            schedule: rule.kind === "schedule" ? rule.schedule : null,
            routes: rule.routes,
            agentKind: draft.agent._tag === "Avazal" ? "avazal" : "connected",
            connectionId: pick?.connectionId ?? null,
            targetId: pick?.targetId ?? null,
          }))
        );
    };

    const change = (
      organizationId: string,
      id: TriggerId,
      set: Partial<typeof trigger.$inferInsert>
    ) =>
      Effect.flatMap(now, (at) =>
        Effect.promise(() =>
          db
            .update(trigger)
            .set({ ...set, updatedAt: at })
            .where(
              and(
                eq(trigger.organizationId, organizationId),
                eq(trigger.id, id)
              )
            )
        )
      ).pipe(Effect.zipRight(one(organizationId, id)));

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

    const rescheduled = (
      organizationId: string,
      id: TriggerId,
      set: Partial<typeof trigger.$inferInsert>,
      when?: TriggerWhen
    ) =>
      Effect.flatMap(
        one(organizationId, id),
        Option.match({
          onNone: () => Effect.succeedNone,
          onSome: (current) =>
            Effect.flatMap(
              firstSlot(current.ownerId, when ?? current.when),
              (nextRunAt) => change(organizationId, id, { ...set, nextRunAt })
            ),
        })
      );

    const moveSlots = (moves: readonly SlotMove[], guard: SQL) =>
      Arr.isNonEmptyReadonlyArray(moves)
        ? Effect.promise(() =>
            db.execute(
              sql`update ${trigger} set next_run_at = v.next, lease_until = null from (values ${slotValues(moves)}) as v(id, slot, next) where ${trigger.id} = v.id and ${trigger.nextRunAt} = v.slot and ${guard}`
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
                  Effect.logWarning(
                    "schedule unreadable, no further slots"
                  ).pipe(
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
            schedule: trigger.schedule,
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
              organizationId: row.organizationId,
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

    const insert = Effect.fn("TriggerStore.insert")(function* (
      member: Member,
      draft: TriggerDraft,
      enabled = true
    ) {
      const id = yield* makeBrandedId(TriggerId, "trg");
      const at = yield* now;
      const row = yield* cells(member.organizationId, id, draft);
      const nextRunAt = yield* firstSlot(member.userId, draft.when);
      yield* Effect.promise(() =>
        db.insert(trigger).values({
          ...row,
          ownerUserId: member.userId,
          nextRunAt,
          enabled,
          enabledAt: enabled ? at : null,
          createdAt: at,
          updatedAt: at,
        })
      );
      return yield* Effect.flatten(one(member.organizationId, id)).pipe(
        Effect.orDie
      );
    });

    const visibleTo = (member: Member) =>
      or(eq(trigger.scope, "team"), eq(trigger.ownerUserId, member.userId));

    return TriggerStore.of({
      list: (member) =>
        select(member.organizationId, visibleTo(member)).pipe(
          Effect.withSpan("TriggerStore.list")
        ),
      visible: (member, id) =>
        select(
          member.organizationId,
          and(eq(trigger.id, id), visibleTo(member))
        ).pipe(Effect.map(Arr.head), Effect.withSpan("TriggerStore.visible")),
      enabledFor: (organizationId, kind) =>
        select(
          organizationId,
          and(eq(trigger.enabled, true), eq(trigger.kind, kind))
        ).pipe(Effect.withSpan("TriggerStore.enabledFor")),
      get: (organizationId, id) =>
        one(organizationId, id).pipe(Effect.withSpan("TriggerStore.get")),
      count: (organizationId) =>
        Effect.promise(() =>
          db
            .select({ total: count() })
            .from(trigger)
            .where(eq(trigger.organizationId, organizationId))
        ).pipe(
          Effect.map((rows) => rows[0]?.total ?? 0),
          Effect.withSpan("TriggerStore.count")
        ),
      insert,
      load: (id) =>
        stored(eq(trigger.id, id)).pipe(
          Effect.map(Arr.head),
          Effect.withSpan("TriggerStore.load")
        ),
      pause: (organizationId, id, reason, until) =>
        Effect.flatMap(now, (at) =>
          Effect.promise(() =>
            db
              .update(trigger)
              .set({
                pausedReason: reason,
                pausedUntil: until,
                notifiedAt: at,
                updatedAt: at,
              })
              .where(
                and(
                  eq(trigger.organizationId, organizationId),
                  eq(trigger.id, id),
                  eq(trigger.enabled, true),
                  or(isNull(trigger.pausedReason), lte(trigger.pausedUntil, at))
                )
              )
              .returning({ id: trigger.id })
          ).pipe(
            Effect.map((rows) =>
              Arr.isNonEmptyReadonlyArray(rows)
                ? Option.some(at)
                : Option.none()
            )
          )
        ).pipe(Effect.withSpan("TriggerStore.pause")),
      update: (organizationId, id, draft, enabled) =>
        cells(organizationId, id, draft).pipe(
          Effect.flatMap((row) =>
            rescheduled(
              organizationId,
              id,
              {
                ...row,
                ...resumed,
                ...(enabled === undefined ? {} : { enabled }),
              },
              draft.when
            )
          ),
          Effect.withSpan("TriggerStore.update")
        ),
      repoint: (organizationId, id, { connectionId, targetId }) =>
        rescheduled(organizationId, id, {
          connectionId,
          targetId,
          ...resumed,
        }).pipe(Effect.withSpan("TriggerStore.repoint")),
      setEnabled: (organizationId, id, enabled) =>
        Effect.flatMap(now, (at) =>
          enabled
            ? rescheduled(organizationId, id, {
                enabled,
                enabledAt: at,
                ...resumed,
              })
            : change(organizationId, id, { enabled })
        ).pipe(Effect.withSpan("TriggerStore.setEnabled")),
      claimDue,
      advance: (slots) =>
        moveSlots(
          slots.map(({ id, slot, next }) => ({ id, from: slot, to: next })),
          sql`true`
        ).pipe(Effect.withSpan("TriggerStore.advance")),
      reschedule,
      planReschedule,
      applyReschedule,
      remove: (organizationId, id) =>
        Effect.promise(() =>
          db
            .delete(trigger)
            .where(
              and(
                eq(trigger.organizationId, organizationId),
                eq(trigger.id, id)
              )
            )
        ).pipe(Effect.asVoid, Effect.withSpan("TriggerStore.remove")),
    });
  })
);
