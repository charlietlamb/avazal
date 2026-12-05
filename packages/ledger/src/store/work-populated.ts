import { type SQL, sql } from "drizzle-orm";
import { liveAt, visibleSubject } from "./visible";

export const populated = (orgId: string, asOfSeq: number): SQL =>
  sql`exists (
    select 1 from ledger.work_members m
    where m.org_id = w.org_id and m.work_id = w.id and ${liveAt("m", asOfSeq)}
      and ${visibleSubject(orgId, asOfSeq, sql`m.subject`)})`;
