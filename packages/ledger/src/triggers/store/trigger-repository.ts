import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { PersonId, TriggerId } from "../../schema/ids";
import type { LedgerTriggerDraft } from "../../schema/trigger";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { select, storeCall } from "../../store/store-call";
import { typesOfWhen } from "../catalogue";
import type { ArmedTrigger } from "../decide";
import { openSpec, sealSpec } from "./trigger-spec";

const TriggerRow = Schema.Struct({
  id: Schema.String,
  owner_id: Schema.String,
  spec: Schema.Uint8ArrayFromSelf,
  enabled: Schema.Boolean,
  enabled_at: Nullable(Instant),
  created_at: Instant,
});

export interface StoredTrigger {
  readonly createdAt: Date;
  readonly draft: LedgerTriggerDraft;
  readonly enabled: boolean;
  readonly enabledAt?: Date;
  readonly id: TriggerId;
  readonly ownerId: PersonId;
}

export interface NewTrigger {
  readonly draft: LedgerTriggerDraft;
  readonly enabled: boolean;
  readonly id: TriggerId;
  readonly now: Date;
  readonly ownerId: PersonId;
}

export const insertTrigger = (
  db: LedgerDb,
  orgId: string,
  trigger: NewTrigger
) =>
  Effect.flatMap(sealSpec(orgId, trigger.id, trigger.draft), (spec) =>
    storeCall(() =>
      db.transaction(async (tx) => {
        await tx.execute(sql`
          insert into ledger.trigger_cursors (org_id, seq)
          select ${orgId}, coalesce((select seq from ledger.watermarks where org_id = ${orgId}), 0)
          on conflict do nothing`);
        await tx.execute(sql`
          insert into ledger.triggers (org_id, id, owner_id, spec, types, enabled, enabled_at, created_at, updated_at)
          values (${orgId}, ${trigger.id}, ${trigger.ownerId}, ${Buffer.from(spec)},
            ${sql.param(typesOfWhen(trigger.draft.when))}::text[], ${trigger.enabled},
            ${trigger.enabled ? trigger.now : null}, ${trigger.now}, ${trigger.now})`);
      })
    )
  );

const opened = (orgId: string, row: typeof TriggerRow.Type) =>
  Effect.map(
    openSpec(orgId, row.id, row.spec),
    Option.map(
      (draft): StoredTrigger => ({
        id: row.id as TriggerId,
        ownerId: row.owner_id as PersonId,
        draft,
        enabled: row.enabled,
        ...(row.enabled_at === undefined ? {} : { enabledAt: row.enabled_at }),
        createdAt: row.created_at,
      })
    )
  );

export const armedOf = (trigger: StoredTrigger): ArmedTrigger => ({
  id: trigger.id,
  enabledAt: trigger.enabledAt ?? trigger.createdAt,
  sources: trigger.draft.when.sources,
});

const COLUMNS = sql`id, owner_id, spec, enabled, enabled_at, created_at`;

export const triggerById = (db: LedgerReader, orgId: string, id: string) =>
  select(
    db,
    TriggerRow,
    sql`select ${COLUMNS} from ledger.triggers where org_id = ${orgId} and id = ${id}`
  ).pipe(
    Effect.flatMap(([row]) =>
      row === undefined ? Effect.succeedNone : opened(orgId, row)
    )
  );

export const enabledTriggers = (db: LedgerReader, orgId: string) =>
  select(
    db,
    TriggerRow,
    sql`select ${COLUMNS} from ledger.triggers where org_id = ${orgId} and enabled order by id`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.forEach(rows, (row) => opened(orgId, row), {
        concurrency: "unbounded",
      })
    ),
    Effect.map((found) => found.flatMap(Option.toArray))
  );

export const armedOrgs = (db: LedgerReader) =>
  select(
    db,
    Schema.Struct({ org_id: Schema.String }),
    sql`select distinct org_id from ledger.triggers where enabled`
  );
