import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { EventId } from "../../schema/ids";
import { Link, LinkKey } from "../../schema/link";
import { WORK_LEVEL_REL } from "../../schema/links-list";
import { Nullable } from "../event-columns";
import type { LedgerReader } from "../ledger-db";
import { select } from "../store-call";
import {
  effectiveEdge,
  liveAt,
  visible,
  visibleEntityEndpoint,
} from "../visible";
import type { WorkScope } from "../work-repository";

const Edge = Schema.Struct({
  ...Link.fields,
  confidence: Nullable(Link.fields.confidence.from),
  key: LinkKey,
  event_id: Nullable(EventId),
});
export type Edge = typeof Edge.Type;

export const entityEdges = (
  db: LedgerReader,
  scope: WorkScope,
  where: SQL,
  limit: number
) =>
  select(
    db,
    Edge,
    sql`select encode(g.key, 'hex') as key, g.from_ref as "from", g.to_ref as "to",
      g.rel, g.tier, g.basis, g.confidence, g.event_id
    from ledger.edges g
    where g.org_id = ${scope.orgId} and ${liveAt("g", scope.asOfSeq)}
      and (g.tier = 'rejected' or ${effectiveEdge("g", scope.asOfSeq)})
      and (${where})
      and ${visibleEntityEndpoint(scope, scope.asOfSeq, sql`g.from_ref`)}
      and ${visibleEntityEndpoint(scope, scope.asOfSeq, sql`g.to_ref`)}
    order by g.rel = ${WORK_LEVEL_REL} desc, coalesce(g.confidence, 1) desc, g.seq, g.key
    limit ${limit}`
  );

export const subjectLinks = (
  scope: WorkScope,
  subject: string
) => {
  const eventIds = sql`select e.id from ledger.events e where ${visible(scope, scope.asOfSeq)} and e.subject = ${subject}`;
  return sql`g.from_ref = ${subject} or g.to_ref = ${subject}
    or g.from_ref in (${eventIds}) or g.to_ref in (${eventIds})`;
};
