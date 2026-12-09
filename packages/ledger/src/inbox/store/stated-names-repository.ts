import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { statedName } from "../../schema/stated-name";
import { openBodies } from "../../store/event-body";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { probe } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";

const RECENT = 5;

export type StatedNames = ReadonlyMap<string, string>;

const NameRow = Schema.Struct({
  id: Schema.String,
  org_id: Schema.String,
  actor: Schema.String,
  body: Schema.Uint8ArrayFromSelf,
});

const namesIn = (
  db: LedgerReader,
  scope: WorkScope,
  actors: readonly string[],
  recent: number
) =>
  actors.length === 0
    ? Effect.succeed<StatedNames>(new Map())
    : select(
        db,
        NameRow,
        sql`select e.id, e.org_id, e.actor, e.body
          from unnest(${textArray(actors)}) as t(actor)
          cross join lateral (
            select e.* from ledger.events e
            where e.org_id = ${scope.orgId} and e.actor = t.actor and ${probe.visible(scope, scope.asOfSeq)}
            order by e.occurred_at desc, e.id desc limit ${recent}
          ) e
          order by e.actor, e.occurred_at desc, e.id desc`
      ).pipe(
        Effect.flatMap((rows) =>
          Effect.map(openBodies(rows), (bodies) => {
            const names = new Map<string, string>();
            rows.forEach((row, index) => {
              const name = statedName(
                Option.getOrUndefined(bodies[index] ?? Option.none())?.data
              );
              if (name && !names.has(row.actor)) {
                names.set(row.actor, name);
              }
            });
            return names as StatedNames;
          })
        )
      );

export const statedNames = (
  db: LedgerReader,
  scope: WorkScope,
  actors: readonly string[]
) =>
  Effect.flatMap(namesIn(db, scope, actors, 1), (latest) =>
    Effect.map(
      namesIn(
        db,
        scope,
        actors.filter((actor) => !latest.has(actor)),
        RECENT
      ),
      (older): StatedNames => new Map([...latest, ...older])
    )
  );
