import { type SQL, sql } from "drizzle-orm";

const quarantined = sql`exists (
  select 1 from ledger.events q
  where q.org_id = d.org_id and q.source_id = d.source_id and q.subject = 'batch:' || d.batch_id
    and q.type = 'avazal.batch.quarantined'
    and not exists (
      select 1 from ledger.events r
      where r.org_id = q.org_id and r.source_id = q.source_id and r.subject = q.subject
        and r.type like 'avazal.batch.%' and r.seq > q.seq
    )
)`;

const backing = (version: SQL, delivery: SQL) => sql`
  select 1 from ledger.version_backing b
  join ledger.deliveries d on d.org_id = b.org_id and d.id = b.delivery_id
  where b.org_id = c.org_id and b.event_id = ${version} and ${delivery}`;

export const backedByBatch = (batchId: string) =>
  sql`exists (${backing(sql`c.event_id`, sql`d.batch_id = ${batchId}`)})`;

export const backedByActive = sql`exists (${backing(
  sql`c.event_id`,
  sql`(d.batch_id is null or not ${quarantined})`
)})`;

export const backedOnlyByBatches = sql`exists (${backing(
  sql`c.event_id`,
  sql`d.batch_id is not null`
)}) and not exists (${backing(sql`c.event_id`, sql`d.batch_id is null`)})`;
