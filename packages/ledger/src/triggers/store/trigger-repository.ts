import { createHash } from "node:crypto";
import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { PersonId, TriggerId } from "../../schema/ids";
import { type LedgerTriggerDraft, TriggerChannel } from "../../schema/trigger";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { select, storeCall } from "../../store/store-call";
import { typesOfWhen } from "../catalogue";
import { type ArmedTrigger, sourcesOf } from "../decide";
import { destinationsOf } from "../destinations";
import type { GmailArm, PinnedGmailArm } from "../gmail-arm";
import { lockGmailArm } from "./gmail-arming";
import { visibleRun } from "./runs-repository";
import { openSpec, sealSpec } from "./trigger-spec";

const TriggerRow = Schema.Struct({
  id: Schema.String,
  owner_id: Schema.String,
  spec: Schema.Uint8ArrayFromSelf,
  enabled: Schema.Boolean,
  enabled_at: Nullable(Instant),
  created_at: Instant,
  last_run_at: Nullable(Instant),
  post_in: Nullable(Schema.Array(TriggerChannel)),
});

export interface StoredTrigger {
  readonly createdAt: Date;
  readonly draft: LedgerTriggerDraft;
  readonly enabled: boolean;
  readonly enabledAt?: Date;
  readonly gmailArm?: GmailArm;
  readonly id: TriggerId;
  readonly lastRunAt?: Date;
  readonly ownerId: PersonId;
  readonly postIn?: readonly TriggerChannel[];
  readonly revision: string;
}

export interface NewTrigger {
  readonly draft: LedgerTriggerDraft;
  readonly enabled: boolean;
  readonly gmailArm?: PinnedGmailArm;
  readonly id: TriggerId;
  readonly now: Date;
  readonly ownerId: PersonId;
}

export const insertTrigger = (
  db: LedgerDb,
  orgId: string,
  trigger: NewTrigger
) =>
  Effect.flatMap(
    sealSpec(orgId, trigger.id, trigger.draft, trigger.gmailArm),
    (spec) =>
      storeCall(() =>
        db.transaction(async (tx) => {
          await tx.execute(sql`
          insert into ledger.trigger_cursors (org_id, seq)
          select ${orgId}, coalesce((select seq from ledger.watermarks where org_id = ${orgId}), 0)
          on conflict do nothing`);
          if (
            trigger.gmailArm !== undefined &&
            !(await lockGmailArm(tx, orgId, trigger.ownerId, trigger.gmailArm))
          ) {
            return false;
          }
          await tx.execute(sql`
          insert into ledger.triggers (org_id, id, owner_id, scope, spec, types, enabled, enabled_at, created_at, updated_at)
          values (${orgId}, ${trigger.id}, ${trigger.ownerId}, ${trigger.draft.scope}, ${Buffer.from(spec)},
            ${sql.param(typesOfWhen(trigger.draft.when))}::text[], ${trigger.enabled},
            ${trigger.enabled ? trigger.now : null}, ${trigger.now}, ${trigger.now})`);
          return true;
        })
      )
  );

const opened = (orgId: string, row: typeof TriggerRow.Type) =>
  Effect.map(
    openSpec(orgId, row.id, row.spec),
    Option.map(
      ({ gmailArm, ...draft }): StoredTrigger => ({
        ...(gmailArm === undefined ? {} : { gmailArm }),
        id: row.id as TriggerId,
        ownerId: row.owner_id as PersonId,
        draft,
        revision: createHash("sha256").update(row.spec).digest("hex"),
        enabled: row.enabled,
        ...(row.enabled_at === undefined ? {} : { enabledAt: row.enabled_at }),
        ...(row.last_run_at === undefined
          ? {}
          : { lastRunAt: row.last_run_at }),
        ...(row.post_in === undefined ? {} : { postIn: row.post_in }),
        createdAt: row.created_at,
      })
    )
  );

export const armedOf = (trigger: StoredTrigger): ArmedTrigger => ({
  id: trigger.id,
  destinations: destinationsOf(trigger.draft),
  enabledAt: trigger.enabledAt ?? trigger.createdAt,
  sources: sourcesOf(trigger.draft),
});

const triggersWhere = (
  db: LedgerReader,
  orgId: string,
  where: SQL,
  includeEvents = false
) =>
  select(
    db,
    TriggerRow,
    sql`select t.id, t.owner_id, t.spec, t.enabled, t.enabled_at, t.created_at, t.post_in,
        (select max(f.created_at) from ledger.fires f
            where f.org_id = t.org_id and f.trigger_id = t.id
              and ${visibleRun(includeEvents)}) as last_run_at
      from ledger.triggers t where t.org_id = ${orgId} and ${where}
      order by t.created_at desc, t.id`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.forEach(rows, (row) => opened(orgId, row), {
        concurrency: "unbounded",
      })
    ),
    Effect.map((found) => found.flatMap(Option.toArray))
  );

export const triggerById = (db: LedgerReader, orgId: string, id: string) =>
  Effect.map(triggersWhere(db, orgId, sql`t.id = ${id}`), (found) =>
    Option.fromNullable(found[0])
  );

export const enabledTriggers = (db: LedgerReader, orgId: string) =>
  triggersWhere(db, orgId, sql`t.enabled`);

export const ownedTriggers = (
  db: LedgerReader,
  orgId: string,
  ownerId: PersonId,
  id?: TriggerId,
  includeEvents = false
) =>
  triggersWhere(
    db,
    orgId,
    id === undefined
      ? sql`t.owner_id = ${ownerId}`
      : sql`t.owner_id = ${ownerId} and t.id = ${id}`,
    includeEvents
  );

export const readableTriggers = (
  db: LedgerReader,
  orgId: string,
  viewer: PersonId,
  id?: TriggerId,
  includeEvents = false
) =>
  triggersWhere(
    db,
    orgId,
    id === undefined
      ? sql`(t.owner_id = ${viewer} or t.scope = 'organization')`
      : sql`(t.owner_id = ${viewer} or t.scope = 'organization') and t.id = ${id}`,
    includeEvents
  );

export const armedOrgs = (db: LedgerReader) =>
  select(
    db,
    Schema.Struct({ org_id: Schema.String }),
    sql`select distinct org_id from ledger.triggers where enabled`
  );

export interface TriggerChange {
  readonly draft?: LedgerTriggerDraft;
  readonly enabled: boolean;
  readonly expected?: Pick<StoredTrigger, "enabled" | "revision" | "ownerId">;
  readonly gmailArm?: PinnedGmailArm;
  readonly now: Date;
  readonly restart?: boolean;
}

const sealedChange = (
  orgId: string,
  id: TriggerId,
  draft: LedgerTriggerDraft | undefined,
  gmailArm: GmailArm | undefined
) =>
  draft === undefined
    ? Effect.succeed(sql``)
    : Effect.map(
        sealSpec(orgId, id, draft, gmailArm),
        (spec) =>
          sql`spec = ${Buffer.from(spec)}, types = ${sql.param(typesOfWhen(draft.when))}::text[], post_in = null,`
      );

export const changeTrigger = (
  db: LedgerDb,
  orgId: string,
  id: TriggerId,
  { draft, enabled, now, restart = false, gmailArm, expected }: TriggerChange
) =>
  Effect.flatMap(sealedChange(orgId, id, draft, gmailArm), (spec) =>
    storeCall(() => {
      const condition =
        expected === undefined
          ? sql``
          : sql`
        and owner_id = ${expected.ownerId} and enabled = ${expected.enabled}
        and encode(sha256(spec), 'hex') = ${expected.revision}`;
      const update = sql`
        update ledger.triggers set ${spec}
          enabled_at = case
            when not ${enabled} then null
            when enabled and not ${restart} then enabled_at
            else ${now}
          end,
          enabled = ${enabled}, updated_at = ${now}, broken = '{}'
        where org_id = ${orgId} and id = ${id} ${condition}
        returning id`;
      if (gmailArm === undefined || expected === undefined) {
        return db.execute(update).then(({ rows }) => rows.length === 1);
      }
      return db.transaction(async (tx) => {
        const { rows } = await tx.execute(sql`
          select id from ledger.triggers where org_id = ${orgId} and id = ${id} ${condition}
          for update`);
        if (
          rows.length !== 1 ||
          !(await lockGmailArm(tx, orgId, expected.ownerId, gmailArm))
        ) {
          return false;
        }
        return (await tx.execute(update)).rows.length === 1;
      });
    })
  );

export const savePostIn = (
  db: LedgerDb,
  orgId: string,
  id: TriggerId,
  postIn: readonly TriggerChannel[]
) =>
  storeCall(() =>
    db.execute(sql`
      update ledger.triggers set post_in = ${JSON.stringify(postIn)}::jsonb
      where org_id = ${orgId} and id = ${id}`)
  );

export const deleteTrigger = (db: LedgerDb, orgId: string, id: TriggerId) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      await tx.execute(
        sql`delete from ledger.fires where org_id = ${orgId} and trigger_id = ${id}`
      );
      await tx.execute(
        sql`delete from ledger.triggers where org_id = ${orgId} and id = ${id}`
      );
    })
  );
