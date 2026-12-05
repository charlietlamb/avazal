import { type SQL, sql } from "drizzle-orm";
import { batchControlType } from "./batch-control";

const controls = sql`(${batchControlType("quarantined")}, ${batchControlType("reactivated")})`;

export const batchQuarantined = (org: SQL, source: SQL, batch: SQL) => sql`
  exists (
    select 1 from ledger.events q
    where q.org_id = ${org} and q.source_id = ${source} and q.subject = 'batch:' || ${batch}
      and q.type = ${batchControlType("quarantined")}
      and not exists (
        select 1 from ledger.events r
        where r.org_id = q.org_id and r.source_id = q.source_id and r.subject = q.subject
          and r.type in ${controls} and r.seq > q.seq
      )
  )`;

const quarantined = batchQuarantined(
  sql`d.org_id`,
  sql`d.source_id`,
  sql`d.batch_id`
);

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
