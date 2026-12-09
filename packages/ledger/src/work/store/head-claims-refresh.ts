import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import { rowsOf } from "../../store/store-call";
import { seqWrite } from "../../store/watermark";
import { lostHeadClaim } from "./head-claims";

const OrgRow = Schema.Struct({ orgId: Schema.String });
const MovedRow = Schema.Struct({ seq: Schema.NullOr(Schema.NumberFromString) });

const open = (alias: string) => sql`${sql.raw(alias)}.until_seq is null`;

const stale = sql`g.until_seq is null and ${lostHeadClaim(open)}
  and exists (
    select 1 from ledger.work_members a
    join ledger.work_members b on b.org_id = a.org_id and b.work_id = a.work_id
    join ledger.work_items w on w.org_id = a.org_id and w.id = a.work_id
    where a.org_id = g.org_id and a.until_seq is null and b.until_seq is null
      and a.kind = 'part_of' and b.kind = 'part_of' and b.subject = g.to_ref and w.seq > g.seq
      and a.subject = coalesce((select v.subject from ledger.events v where v.org_id = g.org_id and v.id = g.from_ref), g.from_ref))`;

const staleOrgs = async (db: LedgerDb) => {
  const { rows } = await db.execute(
    sql`select distinct g.org_id as "orgId" from ledger.edges g where ${stale}`
  );
  return rowsOf(OrgRow)(rows).map(({ orgId }) => orgId);
};

const refreshOrg = (db: LedgerDb, orgId: string) =>
  seqWrite(db, orgId, async (tx, floor) => {
    const { rows } = await tx.execute(sql`
      with s as (select nextval('ledger.seq') as seq),
      closed as (
        update ledger.edges g set until_seq = s.seq from s
        where g.org_id = ${orgId} and ${stale}
        returning g.*, s.seq as at
      ),
      opened as (
        insert into ledger.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, origin, basis, event_id, seq)
        select org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, origin, basis, event_id, at from closed
        returning seq
      )
      select max(seq)::text as seq from opened`);
    const seq = rowsOf(MovedRow)(rows)[0]?.seq ?? floor;
    return { seq, result: seq };
  });

export const refreshHeadClaims = (db: LedgerDb) =>
  Effect.promise(() => staleOrgs(db)).pipe(
    Effect.flatMap((orgs) =>
      Effect.forEach(
        orgs,
        (orgId) => Effect.promise(() => refreshOrg(db, orgId)),
        { discard: true }
      )
    )
  );
