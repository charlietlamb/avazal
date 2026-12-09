import { type SQL, sql } from "drizzle-orm";
import { WORK_REQUEST } from "../links/extract/work-request";
import {
  type Audience,
  effectiveEdge,
  liveAt,
  nativeReply,
  probe,
  SLACK_CHANNEL_REPLY,
} from "./visible";

export const chainMembership = (scope: Audience, asOfSeq: number): SQL =>
  sql`lateral (
    select c.work_id from (
      select m.work_id, 0 as rank from ledger.work_members m
      where m.org_id = ${scope.orgId} and m.subject = e.subject and m.kind = 'part_of' and ${liveAt("m", asOfSeq)}
      union all
      select m.work_id, 1 from ledger.edges r
      left join ledger.events ask on ask.org_id = r.org_id and ask.id = r.to_ref and r.basis = ${SLACK_CHANNEL_REPLY}
      join ledger.work_members m on m.org_id = r.org_id and m.subject = coalesce(ask.subject, r.to_ref)
        and m.kind = 'part_of' and ${liveAt("m", asOfSeq)}
      where r.org_id = ${scope.orgId} and r.rel = 'replies_to' and r.from_ref = e.id and ${liveAt("r", asOfSeq)}
        and (${nativeReply("r")} or (
          r.basis = ${SLACK_CHANNEL_REPLY} and ${probe.visibleEvent(scope, asOfSeq, sql`ask.id`)}
        )) and ${effectiveEdge("r", asOfSeq)}
      union all
      select m.work_id, 2 from ledger.edges r
      join ledger.events ask on ask.org_id = r.org_id and ask.id = r.to_ref
      join ledger.edges citation on citation.org_id = ask.org_id and citation.from_ref = ask.id
        and citation.rel = 'mentions' and citation.basis = ${WORK_REQUEST} and citation.tier = 'extracted'
        and ${liveAt("citation", asOfSeq)} and ${effectiveEdge("citation", asOfSeq)}
      join ledger.work_members target on target.org_id = citation.org_id and target.subject = citation.to_ref
        and target.kind = 'part_of' and ${liveAt("target", asOfSeq)}
      join ledger.work_members m on m.org_id = ask.org_id and m.subject = ask.subject
        and m.work_id = target.work_id and m.kind = 'touches' and ${liveAt("m", asOfSeq)}
      where r.org_id = ${scope.orgId} and r.rel = 'replies_to' and r.from_ref = e.id
        and r.basis = ${SLACK_CHANNEL_REPLY} and ${liveAt("r", asOfSeq)} and ${effectiveEdge("r", asOfSeq)}
        and ${probe.visibleEvent(scope, asOfSeq, sql`ask.id`)}
        and ${probe.visibleSubject(scope, asOfSeq, sql`citation.to_ref`)}
    ) c
    order by c.rank
    limit 1
  ) m on true`;
