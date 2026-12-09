import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { linearIssueId } from "../../asks/cues/resolve-cues";
import { WORK_REQUEST } from "../../links/extract/work-request";
import { openBodies } from "../../store/event-body";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { effectiveEdge, liveAt, visible } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";
import type { ViewerAsk } from "./viewer-asks-repository";

const Request = Schema.Struct({
  ask_id: Schema.String,
  subject: Schema.String,
  source: Schema.String,
  evidence_id: Schema.NullOr(Schema.String),
  evidence_body: Schema.NullOr(Schema.Uint8ArrayFromSelf),
});

export interface RequestedWork {
  readonly linearId?: string;
  readonly source: string;
  readonly subject: string;
}

export const workRequests = (
  db: LedgerReader,
  scope: WorkScope,
  asks: readonly ViewerAsk[]
) =>
  Effect.gen(function* () {
    const rows = yield* select(
      db,
      Request,
      sql`with requests as (
        select a.id as ask_id, min(g.to_ref) as subject, min(owner.source_id) as source, min(g.seq) as linked_seq
        from ledger.events a
        join ledger.edges g on g.org_id = a.org_id and g.from_ref = a.id
        join ledger.work_members target on target.org_id = g.org_id and target.subject = g.to_ref
          and target.kind = 'part_of' and ${liveAt("target", scope.asOfSeq)}
        join ledger.work_members attached on attached.org_id = a.org_id and attached.subject = a.subject
          and attached.work_id = target.work_id and attached.kind in ('part_of', 'touches')
          and ${liveAt("attached", scope.asOfSeq)}
        join lateral (
          select min(e.source_id) as source_id
          from ledger.events e
          where e.subject = g.to_ref and ${visible(scope, scope.asOfSeq)}
          having count(distinct e.source_id) = 1
        ) owner on true
        where a.org_id = ${scope.orgId} and a.id = any(${textArray(asks.filter(({ ask }) => ask.kind === "reply").map(({ ask }) => ask.event.id))})
          and g.rel = 'mentions' and g.basis = ${WORK_REQUEST} and g.tier = 'extracted'
          and ${liveAt("g", scope.asOfSeq)} and ${effectiveEdge("g", scope.asOfSeq)}
          and (not starts_with(g.to_ref, 'linear:') or not exists (
            select 1 from ledger.events e where e.org_id = g.org_id and e.subject = g.to_ref
              and e.source_id <> owner.source_id and e.seq <= ${scope.asOfSeq}
          ))
        group by a.id having count(distinct g.to_ref) = 1
      )
      select r.ask_id, r.subject, r.source, evidence.id as evidence_id, evidence.body as evidence_body
      from requests r
      left join lateral (
        select e.id, e.body from ledger.events e
        where e.subject = r.subject and e.source_id = r.source
          and starts_with(e.type, 'linear.issue.') and ${visible(scope, sql`r.linked_seq`)}
        order by e.seq limit 1
      ) evidence on starts_with(r.subject, 'linear:')`
    );
    const evidence = rows.flatMap(({ ask_id, evidence_id, evidence_body }) =>
      evidence_id === null || evidence_body === null
        ? []
        : [
            {
              ask_id,
              id: evidence_id,
              org_id: scope.orgId,
              body: evidence_body,
            },
          ]
    );
    const bodies = yield* openBodies(evidence);
    const byAsk = new Map(
      evidence.map(({ ask_id }, index) => [
        ask_id,
        Option.getOrUndefined(bodies[index] ?? Option.none()),
      ])
    );
    const targets = new Map<string, RequestedWork>();
    for (const { ask_id, subject, source } of rows) {
      const anchor = byAsk.get(ask_id);
      if (subject.startsWith("linear:") && anchor === undefined) {
        continue;
      }
      const linearId = linearIssueId(anchor?.data);
      targets.set(ask_id, {
        subject,
        source,
        ...(linearId === undefined ? {} : { linearId }),
      });
    }
    return targets;
  });
