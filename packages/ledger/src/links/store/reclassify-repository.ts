import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import { seqWrite } from "../../store/watermark";

export type ClassTable = readonly (readonly [string, string])[];

const OrgRow = Schema.Struct({ orgId: Schema.String });
const MovedRow = Schema.Struct({ seq: Schema.NullOr(Schema.NumberFromString) });

const modelClass = (table: ClassTable) => sql`coalesce((
  select c.cls from unnest(${textArray(table.map(([rel]) => rel))}, ${textArray(table.map(([, cls]) => cls))}) as c(rel, cls)
  where c.rel = g.rel), 'context')`;

const ExistsRow = Schema.Struct({ exists: Schema.Boolean });

const staleOrgs = async (db: LedgerDb, table: ClassTable) => {
  const { rows: found } = await db.execute(
    sql`select to_regclass('ledger.edges') is not null as exists`
  );
  if (!rowsOf(ExistsRow)(found)[0]?.exists) {
    return [];
  }
  const { rows } = await db.execute(sql`
    select distinct g.org_id as "orgId" from ledger.edges g
    where g.until_seq is null and g.rel_class <> ${modelClass(table)}`);
  return rowsOf(OrgRow)(rows).map(({ orgId }) => orgId);
};

const reprojectOrg = (db: LedgerDb, orgId: string, table: ClassTable) =>
  seqWrite(db, orgId, async (tx, floor) => {
    const { rows } = await tx.execute(sql`
      with s as (select nextval('ledger.seq') as seq),
      closed as (
        update ledger.edges g set until_seq = s.seq from s
        where g.org_id = ${orgId} and g.until_seq is null and g.rel_class <> ${modelClass(table)}
        returning g.*, ${modelClass(table)} as cls, s.seq as at
      ),
      opened as (
        insert into ledger.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, origin, basis, event_id, seq)
        select org_id, key, from_ref, to_ref, rel, cls, tier, confidence, origin, basis, event_id, at from closed
        returning seq
      )
      select max(seq)::text as seq from opened`);
    const seq = rowsOf(MovedRow)(rows)[0]?.seq ?? floor;
    return { seq, result: seq };
  });

export const reprojectEdgeClasses = (db: LedgerDb, table: ClassTable) =>
  Effect.promise(() => staleOrgs(db, table)).pipe(
    Effect.flatMap((orgs) =>
      Effect.forEach(
        orgs,
        (orgId) => Effect.promise(() => reprojectOrg(db, orgId, table)),
        { discard: true }
      )
    )
  );
