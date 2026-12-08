import type { Cipher } from "@avazal/crypto/sealing/cipher";
import { sql } from "drizzle-orm";
import { Array as Arr, Effect, Option, Schema } from "effect";
import { statedName } from "../../schema/stated-name";
import { openBody } from "../../store/event-body";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { probe } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";

const RECENT = 5;
const DECRYPT_CONCURRENCY = 16;

export type StatedNames = ReadonlyMap<string, string>;

const NameRow = Schema.Struct({
  id: Schema.String,
  org_id: Schema.String,
  actor: Schema.String,
  body: Schema.Uint8ArrayFromSelf,
});
type NameRow = typeof NameRow.Type;

const firstName = (
  rows: readonly NameRow[]
): Effect.Effect<Option.Option<string>, never, Cipher> =>
  Arr.matchLeft(rows, {
    onEmpty: () => Effect.succeedNone,
    onNonEmpty: (row, rest) =>
      Effect.flatMap(openBody(row.org_id, row.id, row.body), (body) => {
        const name = Option.flatMap(body, ({ data }) =>
          Option.fromNullable(statedName(data))
        );
        return Option.isSome(name) ? Effect.succeed(name) : firstName(rest);
      }),
  });

export const statedNames = (
  db: LedgerReader,
  scope: WorkScope,
  actors: readonly string[]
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
            order by e.occurred_at desc, e.id desc limit ${RECENT}
          ) e
          order by e.actor, e.occurred_at desc, e.id desc`
      ).pipe(
        Effect.flatMap((rows) =>
          Effect.forEach(
            Object.entries(Arr.groupBy(rows, (row) => row.actor)),
            ([actor, own]) =>
              Effect.map(
                firstName(own),
                Option.map((name) => [actor, name] as const)
              ),
            { concurrency: DECRYPT_CONCURRENCY }
          )
        ),
        Effect.map(
          (found): StatedNames => new Map(found.flatMap(Option.toArray))
        )
      );
