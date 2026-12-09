import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import { rowsOf } from "../../store/store-call";
import { seqWrite } from "../../store/watermark";

const OrgRow = Schema.Struct({ orgId: Schema.String });
const ClosedRow = Schema.Struct({
  seq: Schema.NullOr(Schema.NumberFromString),
});

const bridging = sql`g.until_seq is null and g.rel = 'child_of' and g.to_ref like 'github:%/commit/%'
  and exists (select 1 from ledger.events e where e.org_id = g.org_id and e.id = g.from_ref
    and e.type in ('github.check_run.completed', 'github.check_suite.completed'))
  and exists (select 1 from ledger.edges p where p.org_id = g.org_id and p.from_ref = g.from_ref
    and p.until_seq is null and p.rel = 'child_of' and p.to_ref like 'github:%/pull/%')`;

const bridgedOrgs = async (db: LedgerDb) => {
  const { rows } = await db.execute(
    sql`select distinct g.org_id as "orgId" from ledger.edges g where ${bridging}`
  );
  return rowsOf(OrgRow)(rows).map(({ orgId }) => orgId);
};

const closeOrg = (db: LedgerDb, orgId: string) =>
  seqWrite(db, orgId, async (tx, floor) => {
    const { rows } = await tx.execute(sql`
      with s as (select nextval('ledger.seq') as seq),
      closed as (
        update ledger.edges g set until_seq = s.seq from s
        where g.org_id = ${orgId} and ${bridging}
        returning s.seq
      )
      select max(seq)::text as seq from closed`);
    const seq = rowsOf(ClosedRow)(rows)[0]?.seq ?? floor;
    return { seq, result: seq };
  });

export const closeCheckBridges = (db: LedgerDb) =>
  Effect.promise(() => bridgedOrgs(db)).pipe(
    Effect.flatMap((orgs) =>
      Effect.forEach(
        orgs,
        (orgId) => Effect.promise(() => closeOrg(db, orgId)),
        {
          discard: true,
        }
      )
    )
  );
