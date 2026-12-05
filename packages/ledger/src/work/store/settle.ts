import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import type { Lifecycle } from "../types";
import { type Emitter, emitLifecycle } from "./emit";
import { membersOfWorks } from "./members-read";
import { pendingJudgements } from "./pending";
import { txRows } from "./tx-rows";

const Unsettled = Schema.Struct({ id: Schema.String });

const workSubject = sql`'work:' || w.id`;

const lastOf = (type: string) =>
  sql`select max(c.seq) from ledger.events c where c.org_id = w.org_id and c.subject = ${workSubject} and c.type = ${type}`;

export const settleClosed = async (emitter: Emitter, tx: LedgerTx) => {
  const { orgId, floor } = emitter;
  const closed = await txRows(
    tx,
    Unsettled,
    sql`select w.id from ledger.work_items w
      where w.org_id = ${orgId} and w.state = 'closed'
        and coalesce((${lastOf("avazal.work.settled")}), 0) < coalesce((${lastOf("avazal.work.closed")}), 0)`
  );
  const settled = await Promise.all(
    closed.map(async ({ id }): Promise<Lifecycle[]> => {
      const members = await membersOfWorks(tx, orgId, [id]);
      return (await pendingJudgements(tx, orgId, members)) === 0
        ? [{ workId: id, type: "settled", data: { asOfSeq: floor } }]
        : [];
    })
  );
  return emitLifecycle(emitter, tx, settled.flat());
};
