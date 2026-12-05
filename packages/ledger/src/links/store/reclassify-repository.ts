import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { RelationClass } from "../../schema/relation";
import type { LedgerDb } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import { seqWrite } from "../../store/watermark";

const ClassRow = Schema.Struct({ rel: Schema.String, relClass: Schema.String });
const MovedRow = Schema.Struct({
  seq: Schema.NumberFromString,
  moved: Schema.NumberFromString,
});

export const reclassifyEdges = (
  db: LedgerDb,
  orgId: string,
  classOf: (rel: string) => RelationClass
) =>
  seqWrite(db, orgId, async (tx, floor) => {
    const { rows } = await tx.execute(sql`
      select distinct rel, rel_class as "relClass" from ledger.edges
      where org_id = ${orgId} and until_seq is null`);
    const stale = rowsOf(ClassRow)(rows).filter(
      (row) => classOf(row.rel) !== row.relClass
    );
    if (stale.length === 0) {
      return { seq: floor, result: 0 };
    }
    const { rows: moved } = await tx.execute(sql`
      with s as (select nextval('ledger.seq') as seq),
      closed as (
        update ledger.edges g set until_seq = s.seq
        from s, unnest(${textArray(stale.map(({ rel }) => rel))}, ${textArray(stale.map(({ rel }) => classOf(rel)))}) as c(rel, cls)
        where g.org_id = ${orgId} and g.until_seq is null and g.rel = c.rel and g.rel_class <> c.cls
        returning g.*, c.cls, s.seq as at
      ),
      opened as (
        insert into ledger.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, origin, basis, event_id, seq)
        select org_id, key, from_ref, to_ref, rel, cls, tier, confidence, origin, basis, event_id, at from closed
        returning seq
      )
      select (select seq from s)::text as seq, count(*)::text as moved from opened`);
    const [row] = rowsOf(MovedRow)(moved);
    return { seq: row?.seq ?? floor, result: row?.moved ?? 0 };
  });
