import { sql } from "drizzle-orm";
import type { LogFilter } from "../schema/log-filters";
import { EventRow, eventColumns } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { feedOnly, logFilters } from "./log-filters";
import { select } from "./store-call";
import { type Audience, visible } from "./visible";

export const TAIL_PAGE = 500;

export const tailPage = (
  db: LedgerDb,
  audience: Audience,
  after: number,
  watermark: number,
  limit: number,
  filter: LogFilter
) =>
  select(
    db,
    EventRow,
    sql`
    select ${eventColumns(audience, watermark)} from ledger.events e
    where e.org_id = ${audience.orgId} and e.seq > ${after} and e.seq <= ${watermark}
      and ${visible(audience, watermark)} and ${logFilters(filter, audience.orgId, watermark)} and ${feedOnly}
    order by e.seq limit ${limit}`
  );
