import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { hashedId } from "../../store/event-version";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { rowsOf } from "../../store/store-call";

const FIRES_CHANNEL = "ledger_fires";

export interface NewFire {
  readonly cause: string;
  readonly eventId: string;
  readonly triggerId: string;
  readonly workId: string;
}

const Cursor = Schema.Struct({ seq: Schema.NumberFromString });

const fireIdOf = (orgId: string, fire: NewFire) =>
  hashedId("fir", orgId, fire.triggerId, fire.workId, fire.cause);

export const matchedSeq = async (db: LedgerReader, orgId: string) =>
  rowsOf(Cursor)(
    (
      await db.execute(
        sql`select seq::text as seq from ledger.trigger_cursors where org_id = ${orgId}`
      )
    ).rows
  )[0]?.seq ?? 0;

const insertFire = (orgId: string, fire: NewFire, now: Date) => sql`
  insert into ledger.fires (org_id, id, trigger_id, work_id, cause, event_id, created_at)
  select ${orgId}, ${fireIdOf(orgId, fire)}, ${fire.triggerId}, ${fire.workId}, ${fire.cause}, ${fire.eventId}, ${now}
  where not exists (
    select 1 from ledger.fires f
    join ledger.work_items w on w.org_id = f.org_id and w.id = f.work_id
    where f.org_id = ${orgId} and f.trigger_id = ${fire.triggerId} and f.cause = ${fire.cause}
      and w.merged_into = ${fire.workId})
  on conflict do nothing
  returning id`;

export const saveFires = (
  db: LedgerDb,
  orgId: string,
  fires: readonly NewFire[],
  upTo: number,
  now: Date
) =>
  db.transaction(async (tx) => {
    let inserted = 0;
    for (const fire of fires) {
      inserted += (await tx.execute(insertFire(orgId, fire, now))).rows.length;
    }
    await tx.execute(sql`
      insert into ledger.trigger_cursors (org_id, seq) values (${orgId}, ${upTo})
      on conflict (org_id) do update set seq = greatest(ledger.trigger_cursors.seq, excluded.seq)`);
    if (inserted > 0) {
      await tx.execute(sql`select pg_notify(${FIRES_CHANNEL}, ${orgId})`);
    }
    return inserted;
  });
