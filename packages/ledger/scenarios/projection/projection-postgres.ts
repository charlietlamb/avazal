import type { PgClient } from "@effect/sql-pg";
import { Effect, Schema } from "effect";
import {
  isHumanLink,
  LinkRecords,
  type LinkWrite,
  makeLinkRecord,
  type ProjectedEvent,
  ProjectedEvents,
} from "./projection-schema";

export const projectionPostgres = (pg: PgClient.PgClient, run: string) => {
  const readRevision = (lock = false) =>
    pg<{ revision: string }>`
      SELECT revision FROM ledger_scenario_projection.runs
      WHERE run_id = ${run} ${lock ? pg`FOR UPDATE` : pg``}
    `.pipe(Effect.map((rows) => Number(rows[0]?.revision ?? 0)));

  const advance = () =>
    pg<{ revision: string }>`
      UPDATE ledger_scenario_projection.runs SET revision = revision + 1
      WHERE run_id = ${run} RETURNING revision
    `.pipe(Effect.map((rows) => Number(rows[0]?.revision)));

  const insertLinks = (revision: number, links: readonly LinkWrite[]) =>
    links.length === 0
      ? Effect.void
      : pg`
        INSERT INTO ledger_scenario_projection.link_journal
          (run_id, revision, ordinal, link_key, is_human, body)
        VALUES ${pg.insert(
          links.map((link, ordinal) => {
            const row = makeLinkRecord(link, revision);
            return {
              run_id: run,
              revision,
              ordinal,
              link_key: row.key,
              is_human: isHumanLink(row),
              body: pg.json(row),
            };
          })
        )}
      `.pipe(Effect.asVoid);

  return {
    readRevision,
    recordEvent: (event: ProjectedEvent, links: readonly LinkWrite[]) =>
      pg.withTransaction(
        Effect.gen(function* () {
          const current = yield* readRevision(true);
          const stored = yield* pg`
            INSERT INTO ledger_scenario_projection.event_journal
              (run_id, revision, event_id, body)
            VALUES (${run}, ${current + 1}, ${event.id}, ${pg.json(event)})
            ON CONFLICT (run_id, event_id) DO NOTHING
            RETURNING event_id
          `;
          if (!stored.length) {
            return current;
          }
          const revision = yield* advance();
          yield* insertLinks(revision, links);
          return revision;
        })
      ),
    appendLink: (link: LinkWrite) =>
      pg.withTransaction(
        Effect.gen(function* () {
          const revision = yield* advance();
          yield* insertLinks(revision, [link]);
          return revision;
        })
      ),
    readEvents: (asOf: number) =>
      pg<{ body: unknown }>`
        SELECT body FROM ledger_scenario_projection.event_journal
        WHERE run_id = ${run} AND revision <= ${asOf}
      `.pipe(
        Effect.flatMap((rows) =>
          Schema.decodeUnknown(ProjectedEvents)(rows.map(({ body }) => body))
        )
      ),
    readLinks: (asOf: number, history: boolean) =>
      pg<{ body: unknown }>`
        SELECT ${history ? pg`` : pg`DISTINCT ON (link_key)`} body
        FROM ledger_scenario_projection.link_journal
        WHERE run_id = ${run} AND revision <= ${asOf}
        ORDER BY ${history ? pg`revision, ordinal` : pg`link_key, is_human DESC, revision DESC, ordinal DESC`}
      `.pipe(
        Effect.flatMap((rows) =>
          Schema.decodeUnknown(LinkRecords)(rows.map(({ body }) => body))
        )
      ),
  };
};
