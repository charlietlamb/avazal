import { trigger } from "@avazal/db/schema";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import {
  type PauseReason,
  pickOf,
  type TriggerDraft,
  type TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { and, count, eq, isNull, lte, or, sql } from "drizzle-orm";
import { Array as Arr, Effect, Option } from "effect";
import { SealedTriggers } from "./sealed-rows";
import {
  inOrg,
  type TriggerDb,
  type TriggerReads,
  type TriggerSealing,
} from "./trigger-reads";
import { resumed, ruleOf } from "./trigger-rows";
import type { TriggerSchedules } from "./trigger-schedules";
import { now } from "./trigger-slots";

export const makeTriggerWrites = (
  db: TriggerDb,
  sealed: TriggerSealing,
  { one }: TriggerReads,
  { firstSlot }: TriggerSchedules
) => {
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
          when: rule.when,
          prompt: draft.prompt,
          refs: draft.refs?.length ? draft.refs : null,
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
          sources: [...rule.sources],
          events: rule.events,
          schedule: rule.schedule,
          github: rule.github,
          fitsPrompt: rule.fitsPrompt,
          routes: rule.routes,
          agentKind: draft.agent._tag === "Avazal" ? "avazal" : "connected",
          connectionId: pick?.connectionId ?? null,
          targetId: pick?.targetId ?? null,
          model: pick?.model ?? null,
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
          .where(inOrg(organizationId, id))
      )
    ).pipe(Effect.zipRight(one(organizationId, id)));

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

  const newRow = Effect.fn("TriggerStore.newRow")(function* (
    member: Member,
    draft: TriggerDraft,
    enabled: boolean
  ) {
    const id = yield* makeBrandedId(TriggerId, "trg");
    const at = yield* now;
    const row = yield* cells(member.organizationId, id, draft);
    const nextRunAt = yield* firstSlot(member.userId, draft.when);
    return {
      id,
      values: {
        ...row,
        ownerUserId: member.userId,
        nextRunAt,
        enabled,
        enabledAt: enabled ? at : null,
        createdAt: at,
        updatedAt: at,
      },
    };
  });

  const saved = (member: Member, id: TriggerId) =>
    Effect.flatten(one(member.organizationId, id)).pipe(Effect.orDie);

  const insert = Effect.fn("TriggerStore.insert")(function* (
    member: Member,
    draft: TriggerDraft,
    enabled = true
  ) {
    const { id, values } = yield* newRow(member, draft, enabled);
    yield* Effect.promise(() => db.insert(trigger).values(values));
    return yield* saved(member, id);
  });

  const insertWithin = Effect.fn("TriggerStore.insertWithin")(function* (
    member: Member,
    draft: TriggerDraft,
    enabled: boolean,
    limit: number
  ) {
    const { id, values } = yield* newRow(member, draft, enabled);
    const fits = yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${member.organizationId}))`
        );
        const [row] = await tx
          .select({ total: count() })
          .from(trigger)
          .where(eq(trigger.organizationId, member.organizationId));
        if ((row?.total ?? 0) >= limit) {
          return false;
        }
        await tx.insert(trigger).values(values);
        return true;
      })
    );
    return fits ? Option.some(yield* saved(member, id)) : Option.none();
  });

  const update = (
    organizationId: string,
    id: TriggerId,
    draft: TriggerDraft,
    enabled?: boolean
  ) =>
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
    );

  const repoint = (
    organizationId: string,
    id: TriggerId,
    { connectionId, targetId }: AgentPick
  ) =>
    rescheduled(organizationId, id, {
      connectionId,
      targetId,
      ...resumed,
    }).pipe(Effect.withSpan("TriggerStore.repoint"));

  const setEnabled = (
    organizationId: string,
    id: TriggerId,
    enabled: boolean
  ) =>
    Effect.flatMap(now, (at) =>
      enabled
        ? rescheduled(organizationId, id, {
            enabled,
            enabledAt: at,
            ...resumed,
          })
        : change(organizationId, id, { enabled })
    ).pipe(Effect.withSpan("TriggerStore.setEnabled"));

  const pause = (
    organizationId: string,
    id: TriggerId,
    reason: PauseReason,
    until: Date | null
  ) =>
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
              inOrg(organizationId, id),
              eq(trigger.enabled, true),
              or(isNull(trigger.pausedReason), lte(trigger.pausedUntil, at))
            )
          )
          .returning({ id: trigger.id })
      ).pipe(
        Effect.map((rows) =>
          Arr.isNonEmptyReadonlyArray(rows) ? Option.some(at) : Option.none()
        )
      )
    ).pipe(Effect.withSpan("TriggerStore.pause"));

  const remove = (organizationId: string, id: TriggerId) =>
    Effect.promise(() =>
      db.delete(trigger).where(inOrg(organizationId, id))
    ).pipe(Effect.asVoid, Effect.withSpan("TriggerStore.remove"));

  return { insert, insertWithin, pause, remove, repoint, setEnabled, update };
};
