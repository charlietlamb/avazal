import { type SQL, sql } from "drizzle-orm";
import { textArray } from "./pg-array";
import { liveAt, probe } from "./visible";
import { populated } from "./work-populated";
import type { WorkScope } from "./work-repository";

const CLOSED = "avazal.work.closed";
const STATE_EVENTS = ["avazal.work.opened", "avazal.work.reopened", CLOSED];

const stateAt = (asOfSeq: number) => sql`coalesce(
  (select case l.type when ${CLOSED} then 'closed' else 'open' end
    from ledger.events l
    where l.org_id = w.org_id and l.subject = 'work:' || w.id
      and l.type = any(${textArray(STATE_EVENTS)}) and l.seq <= ${asOfSeq}
    order by l.seq desc limit 1),
  w.state)`;

const lastAtAt = (scope: WorkScope) => sql`coalesce(
  (select max(e.occurred_at)
    from ledger.work_members m
    join ledger.events e on e.org_id = m.org_id and e.subject = m.subject
    where m.org_id = w.org_id and m.work_id = w.id and m.kind = 'part_of' and ${liveAt("m", scope.asOfSeq)}
      and ${probe.visible(scope, scope.asOfSeq)}
      and exists (select 1 from ledger.work_items a where a.org_id = m.org_id and a.anchor = m.subject)),
  w.last_at)`;

export const pinnedItems = (scope: WorkScope): SQL => sql`(
  select w.org_id, w.id, w.seq, w.anchor, w.opened_at,
    case when w.seq > ${scope.asOfSeq} then ${stateAt(scope.asOfSeq)} else w.state end as state,
    case when w.seq > ${scope.asOfSeq} then ${lastAtAt(scope)} else w.last_at end as last_at,
    case when w.merged_into is null or ${populated(scope)} then null else w.merged_into end as merged_into
  from ledger.work_items w
  where w.org_id = ${scope.orgId})`;
