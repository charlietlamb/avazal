import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { actorProfiles } from "../../../db/tables/actor-profiles";
import { readActorsSeen } from "../../../store/actors-seen";
import type { LedgerDb } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select, storeCall } from "../../../store/store-call";
import type { WorkScope } from "../../../store/work-repository";
import { type Contact, openContact, sealContact } from "./sealed-contact";

export const UNCHECKED = new Date(0);

export interface RosterEntry {
  readonly actor: string;
  readonly contact: Contact;
}

const Actor = Schema.Struct({ actor: Schema.String });

const Listed = Schema.Struct({
  actor: Schema.String,
  contact: Schema.Uint8ArrayFromSelf,
});

export const saveRoster = (
  db: LedgerDb,
  orgId: string,
  provider: string,
  roster: readonly RosterEntry[]
) =>
  Effect.gen(function* () {
    const rows = yield* Effect.forEach(roster, ({ actor, contact }) =>
      Effect.map(sealContact(orgId, actor, contact), (sealed) => ({
        orgId,
        actor,
        contact: sealed,
        listed: true,
        checkedAt: UNCHECKED,
      }))
    );
    yield* storeCall(() =>
      db.execute(
        sql`update ledger.actor_profiles set listed = false
          where org_id = ${orgId} and listed and split_part(actor, ':', 1) = ${provider}
            and not (actor = any(${textArray(rows.map(({ actor }) => actor))}))`
      )
    );
    if (rows.length === 0) {
      return;
    }
    yield* storeCall(() =>
      db
        .insert(actorProfiles)
        .values(rows)
        .onConflictDoUpdate({
          target: [actorProfiles.orgId, actorProfiles.actor],
          set: {
            contact: sql`excluded.contact`,
            listed: true,
            checkedAt: sql`excluded.checked_at`,
          },
        })
    );
  }).pipe(Effect.withSpan("Roster.save"));

const readRoster = (db: LedgerDb, orgId: string) =>
  select(
    db,
    Listed,
    sql`select actor, contact from ledger.actor_profiles
      where org_id = ${orgId} and listed order by actor`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.forEach(
        rows,
        ({ actor, contact }) =>
          Effect.map(
            openContact(orgId, actor, contact),
            ({ names, image }) => ({
              actor,
              ...(names[0] ? { name: names[0] } : {}),
              ...(image ? { image } : {}),
            })
          ),
        { concurrency: 16 }
      )
    )
  );

const readTeam = (db: LedgerDb, orgId: string) =>
  select(
    db,
    Actor,
    sql`select actor from ledger.actor_profiles
      where org_id = ${orgId} and (team or listed)`
  ).pipe(Effect.map((rows) => new Set(rows.map(({ actor }) => actor))));

export const readKnownActors = (db: LedgerDb, scope: WorkScope) =>
  Effect.map(
    Effect.all([
      readActorsSeen(db, scope),
      readRoster(db, scope.orgId),
      readTeam(db, scope.orgId),
    ]),
    ([seen, roster, teammates]) => {
      const active = new Set(seen.map(({ actor }) => actor));
      return [...seen, ...roster.filter(({ actor }) => !active.has(actor))].map(
        (known) =>
          teammates.has(known.actor) ? { ...known, team: true } : known
      );
    }
  );
