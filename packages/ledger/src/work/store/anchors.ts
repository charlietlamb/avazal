import { sql } from "drizzle-orm";
import { Option, Schema } from "effect";
import type { LinkModel } from "../../links/model/link-model";
import { roleOf } from "../../links/model/roles";
import { openBody } from "../../store/event-body";
import { Instant } from "../../store/event-columns";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { visible } from "../../store/visible";
import { type Run, txRows } from "./tx-rows";

export interface Anchor {
  readonly firstAt: Date;
  readonly firstSeq: number;
  readonly lastAt: Date;
  readonly role: string;
  readonly subject: string;
}

const AnchorRow = Schema.Struct({
  subject: Schema.String,
  first_seq: Schema.NumberFromString,
  first_at: Instant,
  last_at: Instant,
});

const BodyRow = Schema.Struct({
  id: Schema.String,
  subject: Schema.String,
  body: Schema.Uint8ArrayFromSelf,
});

const STATE_LOOKBACK = 8;

export const anchorsOf = async (
  tx: LedgerTx,
  orgId: string,
  asOfSeq: number,
  model: LinkModel,
  nodes: readonly string[]
) => {
  const roles = new Map(
    nodes.flatMap((subject) => {
      const role = roleOf(model, subject);
      return role?.anchor ? [[subject, role.name] as const] : [];
    })
  );
  const rows = await txRows(
    tx,
    AnchorRow,
    sql`select e.subject, min(e.seq) as first_seq, min(e.occurred_at) as first_at, max(e.occurred_at) as last_at
      from ledger.events e
      where e.subject = any(${textArray([...roles.keys()])}) and ${visible(orgId, asOfSeq)}
      group by e.subject`
  );
  return new Map(
    rows.map((row): [string, Anchor] => [
      row.subject,
      {
        subject: row.subject,
        role: roles.get(row.subject) ?? "",
        firstSeq: row.first_seq,
        firstAt: row.first_at,
        lastAt: row.last_at,
      },
    ])
  );
};

export const statesOf = async (
  tx: LedgerTx,
  run: Run,
  orgId: string,
  asOfSeq: number,
  subjects: readonly string[]
) => {
  const rows = await txRows(
    tx,
    BodyRow,
    sql`select x.id, x.subject, x.body from (
        select e.id, e.subject, e.body, row_number() over (partition by e.subject order by e.seq desc) as rn
        from ledger.events e
        where e.subject = any(${textArray(subjects)}) and ${visible(orgId, asOfSeq)}
      ) x where x.rn <= ${STATE_LOOKBACK} order by x.subject, x.rn`
  );
  const states = new Map<string, string>();
  for (const row of rows) {
    if (!states.has(row.subject)) {
      const body = await run(openBody(orgId, row.id, row.body));
      const state = Option.getOrUndefined(body)?.data?.state;
      if (typeof state === "string") {
        states.set(row.subject, state.toLowerCase());
      }
    }
  }
  return states;
};
