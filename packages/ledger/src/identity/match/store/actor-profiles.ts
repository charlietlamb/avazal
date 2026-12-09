import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { actorProfiles } from "../../../db/tables/actor-profiles";
import { IdentityTier } from "../../../schema/tier";
import { Instant } from "../../../store/event-columns";
import type { LedgerDb } from "../../../store/ledger-db";
import { select, storeCall } from "../../../store/store-call";
import { NOT_A_PERSON } from "../../person-actor";
import { UNCHECKED } from "./roster";

const MAX_ORGS = 100;

export const StoredProfile = Schema.Struct({
  actor: Schema.String,
  image: Schema.NullOr(Schema.String),
  photo: Schema.NullOr(Schema.String),
  contact: Schema.Uint8ArrayFromSelf,
  team: Schema.Boolean,
  checkedAt: Instant,
});
export type StoredProfile = typeof StoredProfile.Type;

const CurrentJoinRow = Schema.Struct({
  actor: Schema.String,
  personId: Schema.String,
  tier: IdentityTier,
  applied: Schema.Boolean,
});

const OrgRow = Schema.Struct({ orgId: Schema.String });

export const readProfiles = (db: LedgerDb, orgId: string) =>
  select(
    db,
    StoredProfile,
    sql`select actor, image, photo, contact, team, checked_at as "checkedAt"
      from ledger.actor_profiles where org_id = ${orgId}`
  );

export const saveProfiles = (
  db: LedgerDb,
  orgId: string,
  profiles: readonly StoredProfile[]
) =>
  storeCall(() =>
    profiles.length === 0
      ? Promise.resolve()
      : db
          .insert(actorProfiles)
          .values(profiles.map((profile) => ({ ...profile, orgId })))
          .onConflictDoUpdate({
            target: [actorProfiles.orgId, actorProfiles.actor],
            set: {
              image: sql`excluded.image`,
              photo: sql`excluded.photo`,
              contact: sql`excluded.contact`,
              team: sql`excluded.team`,
              checkedAt: sql`excluded.checked_at`,
            },
          })
          .then(() => undefined)
  );

export const currentJoins = (db: LedgerDb, orgId: string) =>
  select(
    db,
    CurrentJoinRow,
    sql`select actor, person_id as "personId", tier, applied from ledger.identities
      where org_id = ${orgId} and until_seq is null`
  );

export const matchedOrgs = (db: LedgerDb) =>
  select(
    db,
    OrgRow,
    sql`select distinct org_id as "orgId" from ledger.actor_profiles`
  );

export const dueOrgs = (db: LedgerDb, staleBefore: Date) =>
  select(
    db,
    OrgRow,
    sql`select "orgId" from (
        select e.org_id as "orgId", ${UNCHECKED}::timestamptz as due from ledger.events e
        where e.actor is not null and e.actor !~ ${NOT_A_PERSON.source} and not exists (
          select 1 from ledger.actor_profiles p where p.org_id = e.org_id and p.actor = e.actor)
        union all
        select org_id, checked_at from ledger.actor_profiles where checked_at < ${staleBefore}
      ) due group by "orgId" order by min(due) limit ${MAX_ORGS}`
  );
