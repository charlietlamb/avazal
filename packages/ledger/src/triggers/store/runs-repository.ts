import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { FireId, PersonId, TriggerId } from "../../schema/ids";
import { MAX_RUNS } from "../../schema/trigger-runs";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { select, storeCall } from "../../store/store-call";
import { FIRES_CHANNEL } from "./fires-repository";

export const RunRow = Schema.Struct({
  id: Schema.String,
  trigger_id: Schema.String,
  work_id: Schema.String,
  destination: Schema.String,
  state: Schema.String,
  outcome: Nullable(Schema.String),
  reason: Nullable(Schema.String),
  created_at: Instant,
  settled_at: Nullable(Instant),
});
export type RunRow = typeof RunRow.Type;

const ownedRuns = (orgId: string, ownerId: PersonId, where: SQL) => sql`
  select f.id, f.trigger_id, f.work_id, f.destination, f.state, f.outcome, f.reason, f.created_at, f.settled_at
  from ledger.fires f
  join ledger.triggers t on t.org_id = f.org_id and t.id = f.trigger_id
  where f.org_id = ${orgId} and t.owner_id = ${ownerId} and not f.per_event and ${where}
  order by f.created_at desc, f.id limit ${MAX_RUNS}`;

export const runRows = (
  db: LedgerReader,
  orgId: string,
  ownerId: PersonId,
  triggerId?: TriggerId
) =>
  select(
    db,
    RunRow,
    ownedRuns(
      orgId,
      ownerId,
      triggerId === undefined ? sql`true` : sql`f.trigger_id = ${triggerId}`
    )
  );

export const runRow = (
  db: LedgerReader,
  orgId: string,
  ownerId: PersonId,
  id: FireId
) => select(db, RunRow, ownedRuns(orgId, ownerId, sql`f.id = ${id}`));

const RETRYABLE = sql`f.outcome is distinct from 'unknown'
  and (f.state = 'failed' or f.outcome = 'not_sent')`;

export const retryRun = (
  db: LedgerDb,
  orgId: string,
  ownerId: PersonId,
  id: FireId
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      const { rows } = await tx.execute(sql`
        update ledger.fires f
        set state = 'pending', outcome = null, reason = null, delivery = null,
          settled_at = null, attempts = 0, lease_until = null, lease_token = null
        from ledger.triggers t
        where f.org_id = ${orgId} and f.id = ${id} and not f.per_event and ${RETRYABLE}
          and t.org_id = f.org_id and t.id = f.trigger_id and t.owner_id = ${ownerId}
        returning f.id`);
      if (rows.length > 0) {
        await tx.execute(sql`select pg_notify(${FIRES_CHANNEL}, ${orgId})`);
      }
      return rows.length > 0;
    })
  );
