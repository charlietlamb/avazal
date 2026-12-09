import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { EventId } from "../../schema/ids";
import { Link, LinkKey } from "../../schema/link";
import { WORK_LEVEL_REL } from "../../schema/links-list";
import { Nullable } from "../event-columns";
import type { LedgerReader } from "../ledger-db";
import { select } from "../store-call";
import { effectiveEdge, liveAt, probe } from "../visible";
import type { WorkScope } from "../work-repository";

const Edge = Schema.Struct({
  ...Link.fields,
  confidence: Nullable(Link.fields.confidence.from),
  key: LinkKey,
  event_id: Nullable(EventId),
});
export type Edge = typeof Edge.Type;

export type EdgeLookup = { readonly refs: SQL } | { readonly key: Buffer };

const candidates = (scope: WorkScope, lookup: EdgeLookup) => {
  const { orgId, asOfSeq } = scope;
  const live = sql`g.org_id = ${orgId} and ${liveAt("g", asOfSeq)}`;
  return "key" in lookup
    ? sql`candidates as (select g.* from ledger.edges g where ${live} and g.key = ${lookup.key})`
    : sql`refs as materialized (${lookup.refs}),
      candidates as (
        select g.* from ledger.edges g where ${live} and g.from_ref = any(array(select ref from refs))
        union
        select g.* from ledger.edges g where ${live} and g.to_ref = any(array(select ref from refs))
      )`;
};

const CHILD_REL = "child_of";
const SHIPS_REL = "ships";

const endOf = (scope: WorkScope, lookup: EdgeLookup, ref: SQL): SQL =>
  "key" in lookup
    ? ref
    : sql`case when ${ref} = any(array(select ref from refs)) then ''
        else coalesce((select e.subject from ledger.events e where e.org_id = ${scope.orgId} and e.id = ${ref}), ${ref}) end`;

const ranking = sql`g.rel = ${WORK_LEVEL_REL} desc, g.rel = ${CHILD_REL}, coalesce(g.confidence, 1) desc, g.seq, g.key`;

export const entityEdges = (
  db: LedgerReader,
  scope: WorkScope,
  lookup: EdgeLookup,
  limit: number
) =>
  select(
    db,
    Edge,
    sql`with ${candidates(scope, lookup)},
    distinct_edges as (
      select distinct on (g.rel, ends.from_end, ends.to_end) g.*, g.rel = ${SHIPS_REL} and ends.from_end = '' as contents
      from candidates g
      cross join lateral (
        select ${endOf(scope, lookup, sql`g.from_ref`)} as from_end,
          ${endOf(scope, lookup, sql`g.to_ref`)} as to_end
      ) ends
      where (g.tier = 'rejected' or ${effectiveEdge("g", scope.asOfSeq)})
        and ${probe.visibleEntityEndpoint(scope, scope.asOfSeq, sql`g.from_ref`)}
        and ${probe.visibleEntityEndpoint(scope, scope.asOfSeq, sql`g.to_ref`)}
      order by g.rel, ends.from_end, ends.to_end, g.tier = 'rejected', ${ranking}
    )
    select encode(g.key, 'hex') as key, g.from_ref as "from", g.to_ref as "to",
      g.rel, g.tier, g.basis, g.confidence, g.event_id
    from distinct_edges g
    order by g.rel = ${WORK_LEVEL_REL} desc, g.contents desc, ${ranking}
    limit ${limit}`
  );

export const subjectRefs = (scope: WorkScope, subject: string): SQL =>
  sql`select ${subject}::text as ref
    union select e.id from ledger.events e where e.org_id = ${scope.orgId} and e.subject = ${subject}`;
