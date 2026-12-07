import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { EventRow, eventColumns } from "../../../store/event-columns";
import type { LedgerReader } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select } from "../../../store/store-call";
import { visible, wholeOrg } from "../../../store/visible";

const LATEST = Number.MAX_SAFE_INTEGER;
const PER_SUBJECT = 50;

const windowEvents = (
  db: LedgerReader,
  orgId: string,
  window: { readonly from: Date; readonly to: Date },
  cap: number
) =>
  select(
    db,
    EventRow,
    sql`select ${eventColumns(wholeOrg(orgId), LATEST)} from ledger.events e
      where e.org_id = ${orgId}
        and e.occurred_at between ${window.from.toISOString()}::timestamptz and ${window.to.toISOString()}::timestamptz
        and (e.subject like 'slack:%' or e.subject like 'gmail:%' or e.subject like 'linear:%'
          or e.subject like 'github:%/pull/%' or e.subject like 'github:%/issues/%')
        and ${visible(wholeOrg(orgId), LATEST)}
      order by e.occurred_at desc, e.id limit ${cap}`
  );

const subjectEvents = (
  db: LedgerReader,
  orgId: string,
  subjects: ReadonlySet<string>
) =>
  select(
    db,
    EventRow,
    sql`select * from (
        select ${eventColumns(wholeOrg(orgId), LATEST)},
          row_number() over (partition by e.subject order by e.occurred_at desc, e.id) as rank
        from ledger.events e
        where e.org_id = ${orgId} and e.subject = any(${textArray([...subjects])})
          and ${visible(wholeOrg(orgId), LATEST)}
      ) ranked where ranked.rank <= ${PER_SUBJECT}`
  );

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
  Effect.zipWith(
    windowEvents(db, orgId, window, cap),
    window.standing.size === 0
      ? Effect.succeed([])
      : subjectEvents(db, orgId, window.standing),
    (near, standing) => [
      ...new Map([...near, ...standing].map((row) => [row.id, row])).values(),
    ]
  );
