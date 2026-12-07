import { type SQL, sql } from "drizzle-orm";
import { liveAt } from "./visible";

export const chainMembership = (orgId: string, asOfSeq: number): SQL =>
  sql`lateral (
    select m.work_id from ledger.work_members m
    where m.org_id = ${orgId} and m.kind = 'part_of' and ${liveAt("m", asOfSeq)}
      and (m.subject = e.subject or m.subject in (
        select r.to_ref from ledger.edges r
        where r.org_id = ${orgId} and r.rel = 'replies_to' and r.from_ref = e.id and ${liveAt("r", asOfSeq)}))
    order by m.subject = e.subject desc
    limit 1
  ) m on true`;
