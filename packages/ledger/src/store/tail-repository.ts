import { sql } from "drizzle-orm";
import type { LogFilter } from "../schema/log-filters";
import { EventRow, eventColumns } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { logFilters, notWorkLifecycle } from "./log-filters";
import { select } from "./store-call";
import { visible } from "./visible";

export const TAIL_PAGE = 500;

export const tailPage = (
  db: LedgerDb,
  orgId: string,
  after: number,
  watermark: number,
  limit: number,
  filter: LogFilter
) =>
  select(
    db,
    EventRow,
    sql`
    select ${eventColumns(orgId, watermark)} from ledger.events e
    where e.org_id = ${orgId} and e.seq > ${after} and e.seq <= ${watermark}
      and ${visible(orgId, watermark)} and ${logFilters(filter, watermark)} and ${notWorkLifecycle}
    order by e.seq limit ${limit}`
  );
