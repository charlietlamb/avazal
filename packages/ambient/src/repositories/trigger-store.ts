import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentRun, trigger } from "@avazal/db/schema";
import type { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import {
  PauseReason,
  type Trigger,
  type TriggerConditions,
  type TriggerDraft,
  TriggerId,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import {
  and,
  asc,
  count,
  eq,
  getTableColumns,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Effect,
  Layer,
  type Option,
  Schema,
} from "effect";
import { SealedTriggers } from "./sealed-rows";

export interface TriggerStoreShape {
  readonly count: (organizationId: string) => Effect.Effect<number>;
  readonly enabledFor: (
    organizationId: string
  ) => Effect.Effect<readonly Trigger[]>;
  readonly get: (
    organizationId: string,
    id: TriggerId
  ) => Effect.Effect<Option.Option<Trigger>>;
  readonly insert: (
    member: Member,
    draft: TriggerDraft
  ) => Effect.Effect<Trigger>;
  readonly list: (member: Member) => Effect.Effect<readonly Trigger[]>;
  readonly remove: (
    organizationId: string,
    id: TriggerId
  ) => Effect.Effect<void>;
  readonly setEnabled: (
    organizationId: string,
    id: TriggerId,
    enabled: boolean
  ) => Effect.Effect<Option.Option<Trigger>>;
  readonly update: (
    organizationId: string,
    id: TriggerId,
    draft: TriggerDraft
  ) => Effect.Effect<Option.Option<Trigger>>;
}

export class TriggerStore extends Context.Tag("@avazal/ambient/TriggerStore")<
  TriggerStore,
  TriggerStoreShape
>() {}

interface TriggerRow
  extends Omit<typeof trigger.$inferSelect, "name" | "when" | "prompt"> {
  readonly lastRunAt: Date | null;
  readonly name: string;
  readonly prompt: string;
  readonly when: TriggerConditions;
}

const decodeId = Schema.decodeUnknownSync(TriggerId);
const decodeScope = Schema.decodeUnknownSync(TriggerScope);
const decodeReason = Schema.decodeUnknownSync(PauseReason);

const pauseOf = (row: TriggerRow, now: Date): Trigger["paused"] =>
  row.pausedReason === null ||
  (row.pausedUntil !== null && row.pausedUntil <= now)
    ? null
    : { reason: decodeReason(row.pausedReason), until: row.pausedUntil };

const viewOf = (row: TriggerRow, now: Date): Trigger => ({
  id: decodeId(row.id),
  name: row.name,
  scope: decodeScope(row.scope),
  ownerId: row.ownerUserId,
  when: row.when,
  agent:
    row.credentialId === null
      ? null
      : {
          credentialId: row.credentialId as AgentCredentialId,
          targetId: row.targetId,
        },
  prompt: row.prompt,
  enabled: row.enabled,
  paused: pauseOf(row, now),
  lastRunAt: row.lastRunAt,
});

const lastRunAt = sql<Date | null>`(select max(${agentRun.createdAt}) from ${agentRun} where ${agentRun.organizationId} = ${trigger.organizationId} and ${agentRun.triggerId} = ${trigger.id})`;

const resumed = { pausedReason: null, pausedUntil: null, notifiedAt: null };

export const TriggerStoreLive = Layer.effect(
  TriggerStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const select = (organizationId: string, where: SQL | undefined) =>
      Effect.promise(() =>
        db
          .select({ ...getTableColumns(trigger), lastRunAt })
          .from(trigger)
          .where(and(eq(trigger.organizationId, organizationId), where))
          .orderBy(asc(trigger.createdAt))
      ).pipe(
        Effect.flatMap((rows) => sealed.open(SealedTriggers, rows)),
        Effect.zipWith(now, (rows, at) => rows.map((row) => viewOf(row, at)))
      );

    const one = (organizationId: string, id: TriggerId) =>
      Effect.map(select(organizationId, eq(trigger.id, id)), Arr.head);

    const cells = (
      organizationId: string,
      id: TriggerId,
      draft: TriggerDraft
    ) =>
      sealed
        .seal(SealedTriggers, [
          {
            id,
            organizationId,
            name: draft.name,
            when: draft.when,
            prompt: draft.prompt,
          },
        ])
        .pipe(
          Effect.flatMap(Arr.head),
          Effect.orDieWith(() => new Error("sealing returned no row")),
          Effect.map((row) => ({
            ...row,
            scope: draft.scope,
            credentialId: draft.agent.credentialId,
            targetId: draft.agent.targetId,
          }))
        );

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

    const insert = Effect.fn("TriggerStore.insert")(function* (
      member: Member,
      draft: TriggerDraft
    ) {
      const id = yield* makeBrandedId(TriggerId, "trg");
      const at = yield* now;
      const row = yield* cells(member.organizationId, id, draft);
      yield* Effect.promise(() =>
        db.insert(trigger).values({
          ...row,
          ownerUserId: member.userId,
          enabled: true,
          enabledAt: at,
          createdAt: at,
          updatedAt: at,
        })
      );
      return yield* Effect.flatten(one(member.organizationId, id)).pipe(
        Effect.orDie
      );
    });

    return TriggerStore.of({
      list: (member) =>
        select(
          member.organizationId,
          or(eq(trigger.scope, "team"), eq(trigger.ownerUserId, member.userId))
        ).pipe(Effect.withSpan("TriggerStore.list")),
      enabledFor: (organizationId) =>
        select(organizationId, eq(trigger.enabled, true)).pipe(
          Effect.withSpan("TriggerStore.enabledFor")
        ),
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
      update: (organizationId, id, draft) =>
        cells(organizationId, id, draft).pipe(
          Effect.flatMap((row) => change(organizationId, id, row)),
          Effect.withSpan("TriggerStore.update")
        ),
      setEnabled: (organizationId, id, enabled) =>
        Effect.flatMap(now, (at) =>
          change(
            organizationId,
            id,
            enabled ? { enabled, enabledAt: at, ...resumed } : { enabled }
          )
        ).pipe(Effect.withSpan("TriggerStore.setEnabled")),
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
