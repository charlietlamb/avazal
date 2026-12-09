import { sql } from "drizzle-orm";
import { Effect } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import { DELIVERY_CHANNEL } from "./delivery-repository";

const BATCH = "contained_pulls_v2";

export const replayMergedPulls = (db: LedgerDb) =>
  Effect.promise(() =>
    db.execute(sql`
      with merged as (
        select d.* from ledger.deliveries d
        where d.replay_of is null and d.payload is not null and exists (
          select 1 from ledger.events e
          where e.org_id = d.org_id and e.id = any(d.event_ids) and e.type = 'github.pull_request.merged')
      ), batches as (
        insert into ledger.batches (org_id, id, source_id, kind, mapping_version, created_at)
        select distinct org_id, 'bat_' || substr(md5(${BATCH} || source_id), 1, 26), source_id, 'replay', 'unmapped', now()
        from merged
        on conflict do nothing
      ), replays as (
        insert into ledger.deliveries (org_id, id, source_id, batch_id, replay_of, key_scope, generation, payload, received_at)
        select org_id, 'dlv_' || substr(md5(${BATCH} || id), 1, 26), source_id, 'bat_' || substr(md5(${BATCH} || source_id), 1, 26), id, key_scope, generation, payload, received_at
        from merged
        on conflict do nothing
        returning org_id
      )
      select pg_notify(${DELIVERY_CHANNEL}, org_id) from (select distinct org_id from replays) r`)
  ).pipe(Effect.asVoid, Effect.withSpan("LedgerDatabase.replayMergedPulls"));
