import { sql } from "drizzle-orm";
import { Option, Schema } from "effect";
import type { LinkModel } from "../../links/model/link-model";
import { roleOf } from "../../links/model/roles";
import { openBody } from "../../store/event-body";
import { Instant } from "../../store/event-columns";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { visible, wholeOrg } from "../../store/visible";
import {
  lifecycleState,
  STATED_TYPE_PREFIX,
  typedLifecycle,
} from "../lifecycle-state";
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

export interface Stated {
  readonly seq: number;
  readonly state: string;
}

const LifecycleRow = Schema.Struct({
  id: Schema.String,
  seq: Schema.NumberFromString,
  subject: Schema.String,
  type: Schema.String,
  body: Schema.Uint8ArrayFromSelf,
});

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
      where e.subject = any(${textArray([...roles.keys()])}) and ${visible(wholeOrg(orgId), asOfSeq)}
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
    LifecycleRow,
    sql`select e.id, e.seq::text as seq, e.subject, e.type, e.body
        from ledger.events e
        where e.subject = any(${textArray(subjects)}) and ${visible(wholeOrg(orgId), asOfSeq)}
          and (e.type = any(${textArray(typedLifecycle)}) or starts_with(e.type, ${STATED_TYPE_PREFIX}))
        order by e.subject, e.occurred_at desc, e.seq desc`
  );
  const states = new Map<string, Stated>();
  for (const row of rows) {
    if (!states.has(row.subject)) {
      const state = await lifecycleState(
        row.type,
        async () =>
          Option.getOrUndefined(await run(openBody(orgId, row.id, row.body)))
            ?.data
      );
      if (state !== undefined) {
        states.set(row.subject, { state, seq: row.seq });
      }
    }
  }
  return states;
};
