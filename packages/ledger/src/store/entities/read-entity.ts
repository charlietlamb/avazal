import { Effect, Runtime } from "effect";
import { fits } from "../../api/budget";
import type { EntityQuery, EntityView } from "../../schema/entities-get";
import type { EntityRef } from "../../schema/entity-ref";
import type { LedgerDb, LedgerReader } from "../ledger-db";
import { unavailable } from "../store-call";
import { makeStoreMethods } from "../store-methods";
import type { ViewerShape } from "../viewer";
import { audienceOf } from "../visible";
import { readWatermark } from "../watermark";
import { edgesWithEvidence } from "./edge-evidence";
import { entityEdges } from "./edge-repository";
import { citationOf, missing, RELATED_LIMIT } from "./entity-shape";
import { resolveEntity } from "./resolve-entity";

type StoredQuery = EntityQuery & {
  ref: Exclude<EntityRef, { kind: "ask" }>;
};

const OMITTED =
  "Showing a bounded view. Open an individual link or search events for more.";

const withinBudget = (view: EntityView): EntityView => {
  if (fits(view)) {
    return view;
  }
  const { entity, evidence, links } = view;
  if (links.length > 0) {
    const dropped = links.at(-1)?.ref.id;
    return withinBudget({
      entity,
      links: links.slice(0, -1),
      evidence: evidence.filter((item) => item.forLink?.id !== dropped),
      omitted: OMITTED,
    });
  }
  const kept = evidence.slice(0, -1);
  return withinBudget({
    entity:
      "evidence" in entity
        ? { ...entity, evidence: [...new Set(kept.map(({ ref }) => ref.id))] }
        : entity,
    links,
    evidence: kept,
    omitted: OMITTED,
  });
};

const readEntity = (
  db: LedgerReader,
  viewer: ViewerShape,
  { ref, format }: StoredQuery
) =>
  Effect.gen(function* () {
    const { orgId } = viewer;
    const asOfSeq = yield* readWatermark(db, orgId);
    const scope = { ...audienceOf(viewer), asOfSeq };
    if (ref.kind === "link") {
      const [edge] = yield* entityEdges(
        db,
        scope,
        { key: Buffer.from(ref.id, "hex") },
        1
      );
      const [result] =
        edge === undefined
          ? []
          : yield* edgesWithEvidence(db, scope, [edge], format);
      if (result === undefined) {
        return yield* missing;
      }
      return withinBudget({
        entity: result.link,
        links: [],
        evidence: result.evidence,
      });
    }
    const resolved = yield* resolveEntity(db, scope, viewer, { ref, format });
    const edges =
      resolved.edgeRefs === undefined
        ? []
        : yield* entityEdges(
            db,
            scope,
            { refs: resolved.edgeRefs },
            RELATED_LIMIT + 1
          );
    const links = yield* edgesWithEvidence(
      db,
      scope,
      edges.slice(0, RELATED_LIMIT),
      format
    );
    const omitted =
      resolved.textOmitted ||
      resolved.receipts.length > RELATED_LIMIT ||
      edges.length > RELATED_LIMIT;
    return withinBudget({
      entity: resolved.entity,
      links: links.map(({ link }) => link),
      evidence: [
        ...resolved.receipts
          .slice(0, RELATED_LIMIT)
          .map((event) => citationOf(orgId, event, format)),
        ...links.flatMap(({ evidence }) => evidence),
      ],
      ...(omitted ? { omitted: OMITTED } : {}),
    });
  });

export const makeEntityReader = (db: LedgerDb) =>
  Effect.map(
    makeStoreMethods("Entities"),
    ({ forOrg }) =>
      (viewer: ViewerShape, query: StoredQuery) =>
        Effect.gen(function* () {
          const run = Runtime.runPromiseExit(yield* Effect.runtime<never>());
          const exit = yield* unavailable(
            Effect.tryPromise((signal) =>
              db.transaction(
                (tx) =>
                  run(
                    forOrg("get", viewer.orgId)(readEntity(tx, viewer, query)),
                    { signal }
                  ),
                { isolationLevel: "repeatable read", accessMode: "read only" }
              )
            )
          );
          return yield* exit;
        })
  );
