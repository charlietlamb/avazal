import { sql } from "drizzle-orm";
import { EventRow, eventColumns } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { select } from "./store-call";
import { visible } from "./visible";

export const TAIL_PAGE = 500;

export const tailPage = (
  db: LedgerDb,
  orgId: string,
  after: number,
  watermark: number
) =>
  select(
    db,
    EventRow,
    sql`
    select ${eventColumns(orgId, watermark)} from ledger.events e
    where e.org_id = ${orgId} and e.seq > ${after} and e.seq <= ${watermark}
      and ${visible(orgId, watermark)}
    order by e.seq limit ${TAIL_PAGE}`
  );
