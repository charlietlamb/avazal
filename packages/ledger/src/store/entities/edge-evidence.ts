import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { citedForEdge, quoteOf } from "../../links/store/evidence-repository";
import type { Format } from "../../schema/ledger-event";
import type { LinkEvidence } from "../../schema/link";
import type { LedgerReader } from "../ledger-db";
import { textArray } from "../pg-array";
import type { WorkScope } from "../work-repository";
import type { Edge } from "./edge-repository";
import { citationOf, displayOf, endpointRef } from "./entity-shape";
import { type Receipt, receipts } from "./receipt-repository";

const citedOf = (db: LedgerReader, scope: WorkScope, edge: Edge) =>
  edge.event_id === undefined
    ? citedForEdge(db, scope, edge.key)
    : Effect.succeed<readonly LinkEvidence[]>([{ eventId: edge.event_id }]);

const shaped = (
  scope: WorkScope,
  edge: Edge,
  cited: readonly LinkEvidence[],
  byId: ReadonlyMap<string, Receipt>,
  format: Format
) => {
  const ref = { kind: "link" as const, id: edge.key };
  const visible = cited.flatMap((item) => {
    const event = byId.get(item.eventId);
    return event === undefined
      ? []
      : [
          {
            ...citationOf(scope.orgId, event, format),
            forLink: ref,
            ...(format === "detailed"
              ? { field: item.field, ...quoteOf(event, item) }
              : {}),
          },
        ];
  });
  return {
    link: {
      ...displayOf(scope.orgId, ref, edge.rel),
      from: endpointRef(edge.from),
      to: endpointRef(edge.to),
      rel: edge.rel,
      tier: edge.tier,
      basis: edge.basis,
      confidence: edge.confidence,
      evidence: [...new Set(visible.map(({ ref: event }) => event.id))],
      ...(visible.length < cited.length
        ? { evidenceUnavailable: true as const }
        : {}),
    },
    evidence: visible,
  };
};

export const edgesWithEvidence = (
  db: LedgerReader,
  scope: WorkScope,
  edges: readonly Edge[],
  format: Format
) =>
  Effect.gen(function* () {
    const cited = yield* Effect.forEach(edges, (edge) =>
      citedOf(db, scope, edge)
    );
    const ids = [...new Set(cited.flat().map(({ eventId }) => eventId))];
    const opened =
      ids.length === 0
        ? []
        : yield* receipts(
            db,
            scope,
            sql`e.id = any(${textArray(ids)})`,
            ids.length
          );
    const byId = new Map(opened.map((event) => [event.id, event]));
    return edges.map((edge, index) =>
      shaped(scope, edge, cited[index] ?? [], byId, format)
    );
  });
