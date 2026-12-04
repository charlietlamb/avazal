import { PgClient } from "@effect/sql-pg";
import { Effect, Schema } from "effect";
import { type Basis, type LedgerEvent, text } from "../../src/event";
import {
  initializeProjection,
  projectionPostgres,
} from "./projection-postgres";
import {
  type LinkWrite,
  LinkWrites,
  ProjectedEvent,
  ProjectionRevision,
} from "./projection-schema";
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
    const loadSnapshot = (asOf?: number) =>
      Effect.gen(function* () {
        const revision = yield* revisionAt(asOf);
        const [events, rows] = yield* Effect.all(
          [db.readEvents(revision), db.readLinks(revision, false)],
          { concurrency: 2 }
        );
        const links = resolveLinks(events, rows);
        return {
          events,
          revision,
          links,
          workItems: workMembership(events, links),
        };
      });
    const appendLinks = (rows: readonly LinkWrite[]) =>
      Schema.decodeUnknown(LinkWrites)(rows).pipe(
        Effect.flatMap(db.appendLinks)
      );

    return {
      captureRevision: () =>
        db
          .readRevision()
          .pipe(Effect.withSpan("ScenarioProjection.captureRevision")),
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
              op: "assert" as const,
              tier: basis === "derived" ? ("inferred" as const) : basis,
            };
          });
          return yield* db.recordEvent(facts, links);
        }).pipe(Effect.withSpan("ScenarioProjection.recordEvent")),
      appendLink: (write: LinkWrite) =>
        appendLinks([write]).pipe(
          Effect.withSpan("ScenarioProjection.appendLink")
        ),
      appendLinks: (rows: readonly LinkWrite[]) =>
        appendLinks(rows).pipe(
          Effect.withSpan("ScenarioProjection.appendLinks")
        ),
      history: (asOf?: number) =>
        revisionAt(asOf).pipe(
          Effect.flatMap((revision) => db.readLinks(revision, true)),
          Effect.withSpan("ScenarioProjection.history")
        ),
      snapshot: (asOf?: number) =>
        loadSnapshot(asOf).pipe(
          Effect.map(({ revision, links, workItems }) => ({
            revision,
            links,
            workItems,
          })),
          Effect.withSpan("ScenarioProjection.snapshot")
        ),
      groupSnapshot: (asOf: number, ref?: string) =>
        loadSnapshot(asOf).pipe(
          Effect.map(({ revision, events, workItems }) => {
            if (ref === undefined) {
              return { revision, workItems };
            }
            const subject = events.find(({ id }) => id === ref)?.subject ?? ref;
            return {
              revision,
              workItems: workItems.filter(
                ({ id, members }) => id === ref || members.includes(subject)
              ),
            };
          }),
          Effect.withSpan("ScenarioProjection.groupSnapshot")
        ),
    };
  }).pipe(Effect.withSpan("ScenarioProjection.make"));
