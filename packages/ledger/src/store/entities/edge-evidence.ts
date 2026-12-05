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
import { receipts } from "./receipt-repository";

export const edgeWithEvidence = (
  db: LedgerReader,
  scope: WorkScope,
  edge: Edge,
  format: Format
) =>
  Effect.gen(function* () {
    const ref = { kind: "link" as const, id: edge.key };
    const cited: readonly LinkEvidence[] =
      edge.event_id === undefined
        ? yield* citedForEdge(db, scope, edge.key)
        : [{ eventId: edge.event_id }];
    const opened =
      cited.length === 0
        ? []
        : yield* receipts(
            db,
            scope,
            sql`e.id = any(${textArray(cited.map(({ eventId }) => eventId))})`,
            cited.length
          );
    const byId = new Map(opened.map((event) => [event.id, event]));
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
  });
