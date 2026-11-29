import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  agentRun,
  member as orgMember,
  trigger,
  user,
} from "@avazal/db/schema";
import { parseOrganizationRole } from "@avazal/schema/access/org-permissions";
import type { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import { StoredRule } from "@avazal/schema/ambient/triggers/sources";
import {
  type MessageWhen,
  PauseReason,
  type Trigger,
  type TriggerAgent,
  type TriggerConditions,
  type TriggerDraft,
  TriggerScope,
  WHEN_ROUTES,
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
  isNull,
  lte,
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
  Option,
  Schema,
} from "effect";
import { SealedTriggers } from "./sealed-rows";

export type StorableDraft = TriggerDraft & {
  readonly when: MessageWhen;
  readonly agent: Extract<TriggerAgent, { readonly _tag: "Connected" }>;
};

export const isStorable = (draft: TriggerDraft): draft is StorableDraft =>
  draft.when._tag === "Message" && draft.agent._tag === "Connected";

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
    draft: StorableDraft
  ) => Effect.Effect<Trigger>;
  readonly list: (member: Member) => Effect.Effect<readonly Trigger[]>;
  readonly load: (id: TriggerId) => Effect.Effect<Option.Option<StoredTrigger>>;
  readonly pause: (
    organizationId: string,
    id: TriggerId,
    reason: PauseReason,
    until: Date | null
  ) => Effect.Effect<Option.Option<Date>>;
  readonly remove: (
    organizationId: string,
    id: TriggerId
  ) => Effect.Effect<void>;
  readonly repoint: (
    organizationId: string,
    id: TriggerId,
    agent: AgentPick
  ) => Effect.Effect<Option.Option<Trigger>>;
  readonly setEnabled: (
    organizationId: string,
    id: TriggerId,
    enabled: boolean
  ) => Effect.Effect<Option.Option<Trigger>>;
  readonly update: (
    organizationId: string,
    id: TriggerId,
    draft: StorableDraft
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
const decodeRule = Schema.decodeUnknownSync(StoredRule);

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
  agent:
    row.credentialId === null
      ? null
      : {
          _tag: "Connected",
          credentialId: row.credentialId as AgentCredentialId,
          targetId: row.targetId,
        },
  prompt: row.prompt,
  enabled: row.enabled,
  paused: pauseOf(row, now),
  lastRunAt: row.lastRunAt,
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
      draft: StorableDraft
    ) =>
      sealed
        .seal(SealedTriggers, [
          {
            id,
            organizationId,
            name: draft.name,
            when: draft.when.conditions,
            prompt: draft.prompt,
          },
        ])
        .pipe(
          Effect.flatMap(Arr.head),
          Effect.orDieWith(() => new Error("sealing returned no row")),
          Effect.map((row) => ({
            ...row,
            scope: draft.scope,
            routes: draft.routes ?? WHEN_ROUTES.message.defaultRoutes,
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
      draft: StorableDraft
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
      update: (organizationId, id, draft) =>
        cells(organizationId, id, draft).pipe(
          Effect.flatMap((row) =>
            change(organizationId, id, { ...row, ...resumed })
          ),
          Effect.withSpan("TriggerStore.update")
        ),
      repoint: (organizationId, id, { credentialId, targetId }) =>
        change(organizationId, id, { credentialId, targetId, ...resumed }).pipe(
          Effect.withSpan("TriggerStore.repoint")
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
