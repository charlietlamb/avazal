import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { trigger } from "@avazal/db/schema";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import type {
  PauseReason,
  Trigger,
  TriggerDraft,
  WhenKind,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Member } from "@avazal/schema/principal";
import { and, count, eq } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, type Option } from "effect";
import { makeTriggerReads, visibleTo } from "./trigger-reads";
import type { StoredTrigger } from "./trigger-rows";
import { makeTriggerSchedules } from "./trigger-schedules";
import type { DueSlot, Reschedule, SlotAdvance } from "./trigger-slots";
import { makeTriggerWrites } from "./trigger-writes";

export type { StoredTrigger } from "./trigger-rows";
export type { DueSlot, SlotAdvance } from "./trigger-slots";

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
  readonly nativeMessageRules: (
    organizationId: string
  ) => Effect.Effect<readonly StoredTrigger[]>;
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

export const TriggerStoreLive = Layer.effect(
  TriggerStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const reads = makeTriggerReads(db, sealed);
    const schedules = makeTriggerSchedules(db);
    const writes = makeTriggerWrites(db, sealed, reads, schedules);
    const { one, select, stored } = reads;

    return TriggerStore.of({
      ...schedules,
      ...writes,
      list: (member) =>
        select(member.organizationId, visibleTo(member.userId)).pipe(
          Effect.withSpan("TriggerStore.list")
        ),
      visible: (member, id) =>
        select(
          member.organizationId,
          and(eq(trigger.id, id), visibleTo(member.userId))
        ).pipe(Effect.map(Arr.head), Effect.withSpan("TriggerStore.visible")),
      enabledFor: (organizationId, kind) =>
        select(
          organizationId,
          and(eq(trigger.enabled, true), eq(trigger.kind, kind))
        ).pipe(Effect.withSpan("TriggerStore.enabledFor")),
      nativeMessageRules: (organizationId) =>
        stored(
          and(
            eq(trigger.organizationId, organizationId),
            eq(trigger.enabled, true),
            eq(trigger.kind, "message"),
            eq(trigger.agentKind, "avazal")
          )
        ).pipe(Effect.withSpan("TriggerStore.nativeMessageRules")),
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
      load: (id) =>
        stored(eq(trigger.id, id)).pipe(
          Effect.map(Arr.head),
          Effect.withSpan("TriggerStore.load")
        ),
    });
  })
);
