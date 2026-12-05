import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import { rowsOf } from "../../store/store-call";
import { NEXT_SEQ, takenSeq } from "../../store/visibility-seq";
import { seqWrite } from "../../store/watermark";
import { publicSource } from "./source-repository";

const REMOVABLE: ReadonlySet<string> = new Set(["generic", "github"]);

const KindRow = Schema.Struct({ kind: Schema.String });

type Removal = "missing" | "not_removable" | "removed";

export const deleteSource = (db: LedgerDb, orgId: string, sourceId: string) =>
  seqWrite<Removal>(db, orgId, async (tx) => {
    const { rows } = await tx.execute(sql`
      select kind from ledger.sources
      where org_id = ${orgId} and id = ${sourceId} and ${publicSource}
      for update`);
    const kind = rowsOf(KindRow)(rows)[0]?.kind;
    if (kind === undefined) {
      return { seq: 0, result: "missing" };
    }
    if (!REMOVABLE.has(kind)) {
      return { seq: 0, result: "not_removable" };
    }
    const owned = sql`org_id = ${orgId} and source_id = ${sourceId}`;
    const events = sql`select id from ledger.events where ${owned}`;
    const deliveries = sql`select id from ledger.deliveries where ${owned}`;
    const { rows: closed } = await tx.execute(sql`
      with s as (select ${NEXT_SEQ} as seq)
      update ledger.edges g set until_seq = s.seq from s
      where g.org_id = ${orgId} and g.until_seq is null
        and (g.event_id in (${events}) or g.from_ref in (${events}) or g.to_ref in (${events}))
      returning s.seq::text as seq`);
    const inEvents = sql`org_id = ${orgId} and event_id in (${events})`;
    await tx.execute(sql`delete from ledger.match_queue where ${inEvents}`);
    await tx.execute(
      sql`delete from ledger.current_versions where ${inEvents}`
    );
    await tx.execute(sql`delete from ledger.version_log where ${inEvents}`);
    await tx.execute(
      sql`delete from ledger.version_backing where org_id = ${orgId} and (event_id in (${events}) or delivery_id in (${deliveries}))`
    );
    await tx.execute(
      sql`delete from ledger.delivery_events where org_id = ${orgId} and delivery_id in (${deliveries})`
    );
    for (const table of [
      "events",
      "deliveries",
      "batches",
      "dedupe",
      "source_targets",
    ]) {
      await tx.execute(
        sql`delete from ${sql.raw(`ledger.${table}`)} where ${owned}`
      );
    }
    await tx.execute(
      sql`delete from ledger.sources where org_id = ${orgId} and id = ${sourceId}`
    );
    const scope = `ledger:${orgId}:${sourceId}`;
    await tx.execute(sql`
      update ledger.data_keys set wrapped_key = null, destroyed_at = now()
      where destroyed_at is null
        and (scope = ${scope} or starts_with(scope, ${`${scope}:`}))`);
    return { seq: takenSeq(closed), result: "removed" };
  });
