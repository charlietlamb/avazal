import { type SQL, sql } from "drizzle-orm";
import { erasureCovers } from "./erasure";

export const liveAt = (alias: string, asOfSeq: number): SQL => {
  const row = sql.raw(alias);
  return sql`${row}.seq <= ${asOfSeq} and (${row}.until_seq is null or ${row}.until_seq > ${asOfSeq})`;
};

const rejectedPair = (edge: SQL, from: string, to: string, asOfSeq: number) =>
  sql`exists (
    select 1 from ledger.edges r
    where r.org_id = ${edge}.org_id and r.from_ref = ${edge}.${sql.raw(from)} and r.to_ref = ${edge}.${sql.raw(to)}
      and r.tier = 'rejected' and ${liveAt("r", asOfSeq)}
  )`;

export const effectiveEdge = (alias: string, asOfSeq: number): SQL => {
  const edge = sql.raw(alias);
  return sql`${edge}.tier <> 'rejected' and (${edge}.tier = 'confirmed' or (
    not ${rejectedPair(edge, "from_ref", "to_ref", asOfSeq)} and not ${rejectedPair(edge, "to_ref", "from_ref", asOfSeq)}
  ))`;
};

export const appliedIdentity = (asOfSeq: number): SQL =>
  sql`i.applied and ${liveAt("i", asOfSeq)}`;

const sourceEnabled = sql`exists (
  select 1 from ledger.sources s
  where s.org_id = e.org_id and s.id = e.source_id and s.enabled
)`;

const currentAt = (asOfSeq: number) => sql`exists (
  select 1 from ledger.current_versions v
  where v.org_id = e.org_id and v.logical_id = e.logical_id and v.event_id = e.id
    and ${liveAt("v", asOfSeq)}
)`;

const receivedBefore = sql`case when x.seq is null then e.received_at <= x.erased_at else e.seq < x.seq end`;

const notErased = sql`not exists (
  select 1 from ledger.erasures x
  where x.org_id = e.org_id and x.source_id = e.source_id and ${erasureCovers(
    { logicalId: sql`e.logical_id`, keyScope: sql`e.key_scope` },
    { source: receivedBefore, channel: receivedBefore }
  )}
)`;

export const visible = (orgId: string, asOfSeq: number): SQL =>
  sql`e.org_id = ${orgId} and e.seq <= ${asOfSeq} and ${sourceEnabled} and ${currentAt(asOfSeq)} and ${notErased}`;

const visibleEvent = (orgId: string, asOfSeq: number, ref: SQL) =>
  sql`exists (select 1 from ledger.events e where e.org_id = ${orgId} and e.id = ${ref} and ${visible(orgId, asOfSeq)})`;

export const visibleSubject = (orgId: string, asOfSeq: number, ref: SQL) =>
  sql`exists (select 1 from ledger.events e where e.org_id = ${orgId} and e.subject = ${ref} and ${visible(orgId, asOfSeq)})`;

export const visibleAnchor = (
  orgId: string,
  asOfSeq: number,
  anchor: SQL
): SQL =>
  sql`case when ${visibleSubject(orgId, asOfSeq, anchor)} then ${anchor} end`;

export const visibleRef = (orgId: string, asOfSeq: number, ref: SQL) =>
  sql`(case when ${ref} like 'evt\\_%' then ${visibleEvent(orgId, asOfSeq, ref)} else true end)`;

export const visibleEntityEndpoint = (
  orgId: string,
  asOfSeq: number,
  ref: SQL
) =>
  sql`(case when ${ref} like 'evt\\_%' then ${visibleEvent(orgId, asOfSeq, ref)} else ${visibleSubject(orgId, asOfSeq, ref)} end)`;
