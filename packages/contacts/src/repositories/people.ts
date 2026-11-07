import { googleSyncState, peopleProfile } from "@avazal/db/schema";
import { and, eq, like } from "drizzle-orm";
import { Effect } from "effect";
import { PeopleProfiles } from "./sealing/sealed-tables";
import type { Db, Sealed } from "./types";

const PEOPLE_RESOURCES = like(googleSyncState.resource, "people:%");

export const accountsWithPeople = (db: Db) =>
  Effect.all(
    [
      Effect.promise(() =>
        db.selectDistinct({ id: peopleProfile.accountId }).from(peopleProfile)
      ),
      Effect.promise(() =>
        db
          .selectDistinct({ id: googleSyncState.accountId })
          .from(googleSyncState)
          .where(PEOPLE_RESOURCES)
      ),
    ],
    { concurrency: "unbounded" }
  ).pipe(
    Effect.map(([profiles, states]) => [
      ...new Set([...profiles, ...states].map((row) => row.id)),
    ])
  );

export const peopleAddresses = (db: Db, sealed: Sealed, accountId: string) =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db
        .select({
          accountId: peopleProfile.accountId,
          resourceName: peopleProfile.resourceName,
          organizationId: peopleProfile.organizationId,
          emails: peopleProfile.emails,
        })
        .from(peopleProfile)
        .where(eq(peopleProfile.accountId, accountId))
    );
    const opened = yield* sealed.open(PeopleProfiles, rows);
    return [...new Set(opened.flatMap((row) => row.emails))];
  });

export const deletePeople = (db: Db, accountId: string) =>
  db.transaction(async (tx) => {
    await tx
      .delete(peopleProfile)
      .where(eq(peopleProfile.accountId, accountId));
    await tx
      .delete(googleSyncState)
      .where(and(eq(googleSyncState.accountId, accountId), PEOPLE_RESOURCES));
  });
