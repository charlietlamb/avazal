import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import { endpoint } from "./bridges";
import { txRows } from "./tx-rows";

const Subject = Schema.Struct({ subject: Schema.String });

const edgeChanged = (orgId: string, after: number, asOfSeq: number) =>
  sql`g.org_id = ${orgId} and ((g.seq > ${after} and g.seq <= ${asOfSeq}) or (g.until_seq > ${after} and g.until_seq <= ${asOfSeq}))`;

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
    where e.org_id = ${orgId}
      and ((v.seq > ${after} and v.seq <= ${asOfSeq}) or (v.until_seq > ${after} and v.until_seq <= ${asOfSeq}))
    union
    select ${endpoint("from_ref")} from ledger.edges g where ${edgeChanged(orgId, after, asOfSeq)}
    union
    select ${endpoint("to_ref")} from ledger.edges g where ${edgeChanged(orgId, after, asOfSeq)}`
  );
  return rows
    .map(({ subject }) => subject)
    .filter((subject) => !subject.startsWith("work:"));
};
