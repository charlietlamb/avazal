import { sql } from "drizzle-orm";
import { Array as Arr, Effect, Option, Schema } from "effect";
import { statedName } from "../schema/stated-name";
import { type EventBody, openBodies } from "./event-body";
import { Instant } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { type SeenEvent, seenEvent } from "./seen-event";
import { select } from "./store-call";
import { probe } from "./visible";
import type { WorkScope } from "./work-repository";

export interface ActorSeen {
  readonly actor: string;
  readonly image?: string;
  readonly lastSeenAt?: Date;
  readonly latest?: SeenEvent;
  readonly name?: string;
  readonly team?: boolean;
}

const RECENT_PER_ACTOR = 5;
const MAX_ACTORS = 500;

const SeenRow = Schema.Struct({
  id: Schema.String,
  actor: Schema.String,
  type: Schema.String,
  occurred_at: Instant,
  body: Schema.Uint8ArrayFromSelf,
});
type SeenRow = typeof SeenRow.Type;

const textOf = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

interface Seen {
  readonly body: EventBody | undefined;
  readonly row: SeenRow;
}

const seenOf = ([
  first,
  ...rest
]: Arr.NonEmptyReadonlyArray<Seen>): ActorSeen => {
  const all = [first, ...rest];
  const name = all.map(({ body }) => statedName(body?.data)).find(Boolean);
  const image = all
    .map(({ body }) => textOf(body?.data?.actorImage))
    .find(Boolean);
  const opened = all.find((seen) => seen.body !== undefined);
  return {
    actor: first.row.actor,
    lastSeenAt: first.row.occurred_at,
    ...(name ? { name } : {}),
    ...(image ? { image } : {}),
    ...(opened?.body ? { latest: seenEvent(opened.row, opened.body) } : {}),
  };
};

export const readActorsSeen = (db: LedgerDb, scope: WorkScope) =>
  select(
    db,
    SeenRow,
    sql`with recursive actors as (
        (select e.actor from ledger.events e
          where e.org_id = ${scope.orgId} and e.actor is not null order by e.actor limit 1)
        union all
        select (select e.actor from ledger.events e
          where e.org_id = ${scope.orgId} and e.actor is not null and e.actor > a.actor order by e.actor limit 1)
        from actors a where a.actor is not null
      ), latest as (
        select a.actor, l.occurred_at from actors a
        cross join lateral (
          select e.occurred_at from ledger.events e
          where e.actor = a.actor and ${probe.visible(scope, scope.asOfSeq)}
          order by e.occurred_at desc, e.id desc limit 1
        ) l
        where a.actor is not null
        order by l.occurred_at desc, a.actor
        limit ${MAX_ACTORS}
      )
      select seen.id, seen.actor, seen.type, seen.occurred_at, seen.body
      from latest
      cross join lateral (
        select e.id, e.actor, e.type, e.occurred_at, e.body from ledger.events e
        where e.actor = latest.actor and ${probe.visible(scope, scope.asOfSeq)}
        order by e.occurred_at desc, e.id desc limit ${RECENT_PER_ACTOR}
      ) seen
      order by seen.actor, seen.occurred_at desc, seen.id desc`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.map(
        openBodies(rows.map((row) => ({ ...row, org_id: scope.orgId }))),
        (bodies) =>
          Object.values(
            Arr.groupBy(
              rows.map(
                (row, index): Seen => ({
                  row,
                  body: Option.getOrUndefined(bodies[index] ?? Option.none()),
                })
              ),
              ({ row }) => row.actor
            )
          ).map(seenOf)
      )
    )
  );
