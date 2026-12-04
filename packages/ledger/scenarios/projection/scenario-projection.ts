import { PgClient } from "@effect/sql-pg";
import { Effect, Schema } from "effect";
import { type Basis, type LedgerEvent, text } from "../../src/event";
import { projectionPostgres } from "./projection-postgres";
import {
  LinkWrite,
  ProjectedEvent,
  ProjectionRevision,
} from "./projection-schema";
import { initializeProjection } from "./projection-tables";
import { resolveLinks, workMembership } from "./work-membership";

const RunId = text(200);

export const makeScenarioProjection = (runId: string) =>
  Effect.gen(function* () {
    const run = yield* Schema.decodeUnknown(RunId)(runId);
    const pg = yield* PgClient.PgClient;
    yield* initializeProjection(pg, run);
    const db = projectionPostgres(pg, run);

    const revisionAt = (asOf?: number) =>
      Effect.gen(function* () {
        const current = yield* db.readRevision();
        return asOf === undefined
          ? current
          : Math.min(
              current,
              yield* Schema.decodeUnknown(ProjectionRevision)(asOf)
            );
      });
    return {
      recordEvent: (
        event: LedgerEvent,
        bases?: readonly (typeof Basis.Type)[]
      ) =>
        Effect.gen(function* () {
          const status = event.data?.status ?? event.data?.state;
          const facts = yield* Schema.decodeUnknown(ProjectedEvent)({
            ...event,
            status: typeof status === "string" ? status : undefined,
          });
          const links = (event.refs ?? []).map(({ rel, to }, i) => {
            const basis = bases?.[i] ?? "asserted";
            return {
              from: event.subject,
              to,
              rel,
              tier: basis === "derived" ? ("inferred" as const) : basis,
            };
          });
          return yield* db.recordEvent(facts, links);
        }).pipe(Effect.withSpan("ScenarioProjection.recordEvent")),
      appendLink: (write: LinkWrite) =>
        Schema.decodeUnknown(LinkWrite)(write).pipe(
          Effect.flatMap(db.appendLink),
          Effect.withSpan("ScenarioProjection.appendLink")
        ),
      history: (asOf?: number) =>
        revisionAt(asOf).pipe(
          Effect.flatMap((revision) => db.readLinks(revision, true)),
          Effect.withSpan("ScenarioProjection.history")
        ),
      snapshot: (asOf?: number) =>
        Effect.gen(function* () {
          const revision = yield* revisionAt(asOf);
          const [events, rows] = yield* Effect.all(
            [db.readEvents(revision), db.readLinks(revision, false)],
            { concurrency: 2 }
          );
          const links = resolveLinks(events, rows);
          return { revision, links, workItems: workMembership(events, links) };
        }).pipe(Effect.withSpan("ScenarioProjection.snapshot")),
    };
  }).pipe(Effect.withSpan("ScenarioProjection.make"));
