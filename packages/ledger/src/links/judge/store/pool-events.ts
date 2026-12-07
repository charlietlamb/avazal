import { sql } from "drizzle-orm";
import { EventRow, eventColumns } from "../../../store/event-columns";
import type { LedgerReader } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select } from "../../../store/store-call";
import { visible } from "../../../store/visible";

const LATEST = Number.MAX_SAFE_INTEGER;

export const poolEvents = (
  db: LedgerReader,
  orgId: string,
  window: {
    readonly from: Date;
    readonly standing: ReadonlySet<string>;
    readonly to: Date;
  },
  cap: number
) =>
  select(
    db,
    EventRow,
    sql`select ${eventColumns(orgId, LATEST)} from ledger.events e
      where e.org_id = ${orgId}
        and ((e.occurred_at between ${window.from.toISOString()}::timestamptz and ${window.to.toISOString()}::timestamptz
          and (e.subject like 'slack:%' or e.subject like 'linear:%'
            or e.subject like 'github:%/pull/%' or e.subject like 'github:%/issues/%'))
          or e.subject = any(${textArray([...window.standing])}))
        and ${visible(orgId, LATEST)}
      order by e.occurred_at desc, e.id limit ${cap}`
  );
