import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { LinkRef } from "../../schema/link";
import {
  EventLink,
  MAX_EVENT_LINKS,
  WORK_LEVEL_REL,
} from "../../schema/links-list";
import { Nullable } from "../../store/event-columns";
import { findEvent } from "../../store/event-get";
import type { LedgerDb } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { effectiveEdge, liveAt, visibleRef } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";
import { readEvidence } from "./evidence-repository";

const EVIDENCE_CONCURRENCY = 8;

const EdgeRow = Schema.Struct({
  ...LinkRef.fields,
  tier: Schema.String,
  basis: Schema.String,
  confidence: Nullable(Schema.Number),
});

const decodeLink = Schema.decodeUnknown(EventLink);

const edgesOf = (db: LedgerDb, scope: WorkScope, ids: readonly string[]) => {
  const { orgId, asOfSeq } = scope;
  return select(
    db,
    EdgeRow,
    sql`select g.from_ref as from, g.to_ref as to, g.rel, g.tier, g.basis, g.confidence
      from ledger.edges g
      where g.org_id = ${orgId} and ${liveAt("g", asOfSeq)} and ${effectiveEdge("g", asOfSeq)}
        and (g.from_ref = any(${textArray(ids)}) or g.to_ref = any(${textArray(ids)}))
        and ${visibleRef(orgId, asOfSeq, sql`g.from_ref`)} and ${visibleRef(orgId, asOfSeq, sql`g.to_ref`)}
      order by g.rel = ${WORK_LEVEL_REL} desc, coalesce(g.confidence, 1) desc, g.seq, g.key
      limit ${MAX_EVENT_LINKS}`
  );
};

export const readEventLinks = (db: LedgerDb, scope: WorkScope, id: string) =>
  Effect.gen(function* () {
    const event = yield* findEvent(db, scope, id);
    const edges = yield* edgesOf(db, scope, [id, event.subject]);
    return yield* Effect.forEach(
      edges,
      (edge) =>
        readEvidence(db, scope, edge).pipe(
          Effect.flatMap((evidence) =>
            Effect.orDie(decodeLink({ ...edge, evidence }))
          )
        ),
      { concurrency: EVIDENCE_CONCURRENCY }
    );
  });
