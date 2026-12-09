import { type SQL, sql } from "drizzle-orm";
import { liveAt } from "./visible";

export const chainMembership = (orgId: string, asOfSeq: number): SQL =>
  sql`lateral (
    select c.work_id from (
      select m.work_id, 0 as rank from ledger.work_members m
      where m.org_id = ${orgId} and m.subject = e.subject and m.kind = 'part_of' and ${liveAt("m", asOfSeq)}
      union all
      select m.work_id, 1 from ledger.edges r
      join ledger.work_members m on m.org_id = r.org_id and m.subject = r.to_ref
        and m.kind = 'part_of' and ${liveAt("m", asOfSeq)}
      where r.org_id = ${orgId} and r.rel = 'replies_to' and r.from_ref = e.id and ${liveAt("r", asOfSeq)}
    ) c
    order by c.rank
    limit 1
  ) m on true`;
