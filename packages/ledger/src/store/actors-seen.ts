import { sql } from "drizzle-orm";
import { Array as Arr, Effect, Option, Schema } from "effect";
import { statedName } from "../schema/stated-name";
import { openBody } from "./event-body";
import { Instant } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { select } from "./store-call";
import { visible } from "./visible";
import type { WorkScope } from "./work-repository";

export interface ActorSeen {
  readonly actor: string;
  readonly image?: string;
  readonly lastSeenAt?: Date;
  readonly name?: string;
  readonly team?: boolean;
}

const RECENT_PER_ACTOR = 5;
const MAX_ACTORS = 500;
const DECRYPT_CONCURRENCY = 16;

const SeenRow = Schema.Struct({
  id: Schema.String,
  actor: Schema.String,
  occurred_at: Instant,
  body: Schema.Uint8ArrayFromSelf,
});
type SeenRow = typeof SeenRow.Type;

const textOf = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

const statedOf = (orgId: string) => (row: SeenRow) =>
  Effect.map(
    openBody(orgId, row.id, row.body),
    (body) => Option.getOrUndefined(body)?.data
  );

const seenOf =
  (orgId: string) =>
  ([latest, ...rest]: Arr.NonEmptyReadonlyArray<SeenRow>) =>
    Effect.map(
      Effect.forEach([latest, ...rest], statedOf(orgId)),
      (data): ActorSeen => {
        const name = data.map(statedName).find(Boolean);
        const image = data
          .map((fields) => textOf(fields?.actorImage))
          .find(Boolean);
        return {
          actor: latest.actor,
          lastSeenAt: latest.occurred_at,
          ...(name ? { name } : {}),
          ...(image ? { image } : {}),
        };
      }
    );

export const readActorsSeen = (db: LedgerDb, scope: WorkScope) =>
  select(
    db,
    SeenRow,
    sql`with seen as (
        select e.id, e.actor, e.occurred_at, e.body,
          row_number() over (partition by e.actor order by e.occurred_at desc, e.id desc) as recent
        from ledger.events e
        where e.actor is not null and ${visible(scope, scope.asOfSeq)}
      ), latest as (
        select actor from seen where recent = 1
        order by occurred_at desc, actor
        limit ${MAX_ACTORS}
      )
      select seen.id, seen.actor, seen.occurred_at, seen.body
      from seen join latest using (actor)
      where seen.recent <= ${RECENT_PER_ACTOR}
      order by seen.actor, seen.recent`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.forEach(
        Object.values(Arr.groupBy(rows, (row) => row.actor)),
        seenOf(scope.orgId),
        { concurrency: DECRYPT_CONCURRENCY }
      )
    )
  );
