import { Database } from "@avazal/db/client";
import { triggerSkip } from "@avazal/db/schema";
import type { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import type { Fired } from "@avazal/schema/ambient/triggers/fired";
import {
  type SkipReason,
  TriggerSkip,
} from "@avazal/schema/ambient/triggers/skip";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { makeId } from "@avazal/schema/ids/make-id";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Array as Arr, Clock, Context, Effect, Layer, Schema } from "effect";

const MAX_SKIPS = 200;

const decodeSkips = Schema.decodeUnknownSync(Schema.Array(TriggerSkip));
const encodeFired = Schema.encodeSync(TriggerSkip.fields.fired);

export interface TriggerSkipsShape {
  readonly list: (
    organizationId: string,
    triggerIds: readonly TriggerId[]
  ) => Effect.Effect<readonly TriggerSkip[]>;
  readonly record: (
    organizationId: string,
    triggerId: TriggerId,
    reason: SkipReason,
    fired: Fired,
    wouldFireAt?: TriggerSensitivity | null
  ) => Effect.Effect<void>;
}

export class TriggerSkips extends Context.Tag("@avazal/ambient/TriggerSkips")<
  TriggerSkips,
  TriggerSkipsShape
>() {}

export const TriggerSkipsLive = Layer.effect(
  TriggerSkips,
  Effect.map(Database, (db) =>
    TriggerSkips.of({
      record: (organizationId, triggerId, reason, fired, wouldFireAt = null) =>
        Effect.all({ id: makeId("tskp"), ms: Clock.currentTimeMillis }).pipe(
          Effect.flatMap(({ id, ms }) =>
            Effect.promise(() =>
              db.insert(triggerSkip).values({
                id,
                organizationId,
                triggerId,
                reason,
                fired: encodeFired(fired),
                wouldFireAt,
                at: new Date(ms),
              })
            )
          ),
          Effect.asVoid,
          Effect.annotateLogs({ triggerId, reason }),
          Effect.withSpan("TriggerSkips.record")
        ),
      list: (organizationId, triggerIds) =>
        (Arr.isEmptyReadonlyArray(triggerIds)
          ? Effect.succeed([])
          : Effect.promise(() =>
              db
                .select({
                  id: triggerSkip.id,
                  triggerId: triggerSkip.triggerId,
                  reason: triggerSkip.reason,
                  fired: triggerSkip.fired,
                  wouldFireAt: triggerSkip.wouldFireAt,
                  at: triggerSkip.at,
                })
                .from(triggerSkip)
                .where(
                  and(
                    eq(triggerSkip.organizationId, organizationId),
                    inArray(triggerSkip.triggerId, [...triggerIds])
                  )
                )
                .orderBy(desc(triggerSkip.at))
                .limit(MAX_SKIPS)
            ).pipe(
              Effect.map((rows) =>
                decodeSkips(
                  rows.map((row) => ({ ...row, at: row.at.toISOString() }))
                )
              )
            )
        ).pipe(Effect.withSpan("TriggerSkips.list")),
    })
  )
);
