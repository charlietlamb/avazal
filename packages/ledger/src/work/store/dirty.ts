import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { erasureCovers } from "../../store/erasure";
import type { LedgerTx } from "../../store/ledger-db";
import { endpoint } from "./bridges";
import { txRows } from "./tx-rows";

const Subject = Schema.Struct({ subject: Schema.String });

const within = (column: SQL, after: number, asOfSeq: number) =>
  sql`(${column} > ${after} and ${column} <= ${asOfSeq})`;

const rangeChanged = (alias: string, after: number, asOfSeq: number) =>
  sql`(${within(sql.raw(`${alias}.seq`), after, asOfSeq)} or ${within(sql.raw(`${alias}.until_seq`), after, asOfSeq)})`;

const edgeChanged = (orgId: string, after: number, asOfSeq: number) =>
  sql`g.org_id = ${orgId} and ${rangeChanged("g", after, asOfSeq)}`;

const anyErasure = erasureCovers(
  { logicalId: sql`e.logical_id`, keyScope: sql`e.key_scope` },
  { source: sql`true`, channel: sql`true` }
);

export const dirtySubjects = async (
  tx: LedgerTx,
  orgId: string,
  asOfSeq: number,
  after: number
) => {
  const rows = await txRows(
    tx,
    Subject,
    sql`
    select e.subject from ledger.events e
    where e.org_id = ${orgId} and e.seq > ${after} and e.seq <= ${asOfSeq}
    union
    select e.subject from ledger.events e
    join ledger.current_versions v on v.org_id = e.org_id and v.event_id = e.id
    where e.org_id = ${orgId} and ${rangeChanged("v", after, asOfSeq)}
    union
    select e.subject from ledger.erasures x
    join ledger.events e on e.org_id = x.org_id and e.source_id = x.source_id
    where x.org_id = ${orgId} and ${within(sql`x.seq`, after, asOfSeq)} and ${anyErasure}
    union
    select e.subject from ledger.sources s
    join ledger.events e on e.org_id = s.org_id and e.source_id = s.id
    where s.org_id = ${orgId} and ${within(sql`s.visibility_seq`, after, asOfSeq)}
    union
    select ${endpoint("from_ref")} from ledger.edges g where ${edgeChanged(orgId, after, asOfSeq)}
    union
    select ${endpoint("to_ref")} from ledger.edges g where ${edgeChanged(orgId, after, asOfSeq)}`
  );
  return rows
    .map(({ subject }) => subject)
    .filter((subject) => !subject.startsWith("work:"));
};
