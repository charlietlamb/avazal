import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { WORK_REQUEST } from "../../links/extract/work-request";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { effectiveEdge, liveAt, probe } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";
import type { ViewerAsk } from "./viewer-asks-repository";

const Request = Schema.Struct({ id: Schema.String, target: Schema.String });

export const workRequests = (
  db: LedgerReader,
  scope: WorkScope,
  asks: readonly ViewerAsk[]
) =>
  Effect.map(
    select(
      db,
      Request,
      sql`select a.id, min(g.to_ref) as target
        from ledger.events a
        join ledger.edges g on g.org_id = a.org_id and g.from_ref = a.id
        join ledger.work_members target on target.org_id = g.org_id and target.subject = g.to_ref
          and target.kind = 'part_of' and ${liveAt("target", scope.asOfSeq)}
        join ledger.work_members attached on attached.org_id = a.org_id and attached.subject = a.subject
          and attached.work_id = target.work_id and attached.kind in ('part_of', 'touches')
          and ${liveAt("attached", scope.asOfSeq)}
        where a.org_id = ${scope.orgId} and a.id = any(${textArray(asks.filter(({ ask }) => ask.kind === "reply").map(({ ask }) => ask.event.id))})
          and g.rel = 'mentions' and g.basis = ${WORK_REQUEST} and g.tier = 'extracted'
          and ${liveAt("g", scope.asOfSeq)} and ${effectiveEdge("g", scope.asOfSeq)}
          and ${probe.visibleSubject(scope, scope.asOfSeq, sql`g.to_ref`)}
        group by a.id having count(distinct g.to_ref) = 1`
    ),
    (rows) => new Map(rows.map(({ id, target }) => [id, target]))
  );
