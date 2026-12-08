import type { Cipher } from "@avazal/crypto/sealing/cipher";
import { sql } from "drizzle-orm";
import { Array as Arr, Effect, Option, Schema } from "effect";
import { statedName } from "../schema/stated-name";
import { openBody } from "./event-body";
import { Instant } from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { select } from "./store-call";
import { probe } from "./visible";
import type { WorkScope } from "./work-repository";

export interface ActorSeen {
  readonly actor: string;
  readonly image?: string;
  readonly lastSeenAt?: Date;
  readonly name?: string;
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

interface Profile {
  readonly image?: string | undefined;
  readonly name?: string | undefined;
}

const profileOf = (
  orgId: string,
  rows: readonly SeenRow[],
  found: Profile = {}
): Effect.Effect<Profile, never, Cipher> =>
  Arr.matchLeft(rows, {
    onEmpty: () => Effect.succeed(found),
    onNonEmpty: (row, rest) =>
      Effect.flatMap(statedOf(orgId)(row), (data) => {
        const next = {
          name: found.name ?? statedName(data),
          image: found.image ?? textOf(data?.actorImage),
        };
        return next.name && next.image
          ? Effect.succeed(next)
          : profileOf(orgId, rest, next);
      }),
  });

const seenOf = (orgId: string) => (rows: Arr.NonEmptyReadonlyArray<SeenRow>) =>
  Effect.map(
    profileOf(orgId, rows),
    ({ name, image }): ActorSeen => ({
      actor: rows[0].actor,
      lastSeenAt: rows[0].occurred_at,
      ...(name ? { name } : {}),
      ...(image ? { image } : {}),
    })
  );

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
      select seen.id, seen.actor, seen.occurred_at, seen.body
      from latest
      cross join lateral (
        select e.id, e.actor, e.occurred_at, e.body from ledger.events e
        where e.actor = latest.actor and ${probe.visible(scope, scope.asOfSeq)}
        order by e.occurred_at desc, e.id desc limit ${RECENT_PER_ACTOR}
      ) seen
      order by seen.actor, seen.occurred_at desc, seen.id desc`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.forEach(
        Object.values(Arr.groupBy(rows, (row) => row.actor)),
        seenOf(scope.orgId),
        { concurrency: DECRYPT_CONCURRENCY }
      )
    )
  );
