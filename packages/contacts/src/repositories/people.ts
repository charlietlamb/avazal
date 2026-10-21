import {
  contactEmail,
  googleSyncState,
  mailAccount,
  peopleProfile,
} from "@avazal/db/schema";
import { and, eq, inArray, like, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { PeopleProfile, PersonChange } from "../domain/people-merge";
import type { Db, Owner } from "./interactions";

export const PEOPLE_SOURCES = ["otherContacts", "connections"] as const;
export type PeopleSource = (typeof PEOPLE_SOURCES)[number];

export const peopleResource = (source: PeopleSource) => `people:${source}`;

const RESOURCE_PREFIX: Record<PeopleSource, string> = {
  otherContacts: "otherContacts/",
  connections: "people/",
};

export const PeopleCursor = Schema.Struct({ syncToken: Schema.String });
export type PeopleCursor = typeof PeopleCursor.Type;
const decodeCursor = Schema.decodeUnknownOption(PeopleCursor);

const SYNCING = ["Backfilling", "Live", "Degraded"];
const CHUNK = 1000;

export interface PeopleAccount {
  readonly accountId: string;
  readonly active: boolean;
  readonly cursors: ReadonlyMap<string, PeopleCursor>;
  readonly organizationId: string;
  readonly scope: string | null;
  readonly userId: string;
}

export const peopleAccount = async (
  db: Db,
  accountId: string
): Promise<PeopleAccount | undefined> => {
  const [row] = await db
    .select({
      organizationId: mailAccount.organizationId,
      userId: mailAccount.userId,
      scope: mailAccount.scope,
      status: mailAccount.status,
    })
    .from(mailAccount)
    .where(eq(mailAccount.id, accountId));
  if (!row) {
    return;
  }
  const states = await db
    .select({
      resource: googleSyncState.resource,
      cursor: googleSyncState.cursor,
    })
    .from(googleSyncState)
    .where(
      and(
        eq(googleSyncState.accountId, accountId),
        like(googleSyncState.resource, "people:%")
      )
    );
  return {
    accountId,
    organizationId: row.organizationId,
    userId: row.userId,
    scope: row.scope,
    active: SYNCING.includes(row.status),
    cursors: new Map(
      states.flatMap(({ resource, cursor }) =>
        decodeCursor(cursor).pipe((decoded) =>
          decoded._tag === "Some" ? [[resource, decoded.value] as const] : []
        )
      )
    ),
  };
};

export const syncingAccounts = async (db: Db, withoutPeople: boolean) =>
  db
    .select({ id: mailAccount.id, scope: mailAccount.scope })
    .from(mailAccount)
    .where(
      and(
        inArray(mailAccount.status, SYNCING),
        withoutPeople
          ? sql`not exists (select 1 from ${googleSyncState} where ${googleSyncState.accountId} = ${mailAccount.id} and ${googleSyncState.resource} like 'people:%')`
          : undefined
      )
    );

export interface PeopleBatch {
  readonly changes: readonly PersonChange[];
  readonly reset: boolean;
}

/* Stores one page of People changes; returns every address whose profile
   changed and the address groups each upserted profile links together. */
export const applyPeople = (
  db: Db,
  account: PeopleAccount,
  source: PeopleSource,
  batch: PeopleBatch,
  now: Date
) =>
  db.transaction(async (tx) => {
    const ofAccount = eq(peopleProfile.accountId, account.accountId);
    const names = batch.changes.map((change) => change.resourceName);
    const previous = await tx
      .select({ emails: peopleProfile.emails })
      .from(peopleProfile)
      .where(
        and(
          ofAccount,
          batch.reset
            ? like(peopleProfile.resourceName, `${RESOURCE_PREFIX[source]}%`)
            : inArray(peopleProfile.resourceName, names)
        )
      );
    if (batch.reset || names.length > 0) {
      await tx
        .delete(peopleProfile)
        .where(
          and(
            ofAccount,
            batch.reset
              ? like(peopleProfile.resourceName, `${RESOURCE_PREFIX[source]}%`)
              : inArray(peopleProfile.resourceName, names)
          )
        );
    }
    const upserted = [
      ...new Map(
        batch.changes.flatMap((change) =>
          change._tag === "Upserted" ? [[change.resourceName, change]] : []
        )
      ).values(),
    ];
    for (let start = 0; start < upserted.length; start += CHUNK) {
      await tx.insert(peopleProfile).values(
        upserted
          .slice(start, start + CHUNK)
          .map(({ resourceName, profile }) => ({
            accountId: account.accountId,
            organizationId: account.organizationId,
            userId: account.userId,
            resourceName,
            ...profile,
            emails: [...profile.emails],
            updatedAt: now,
          }))
      );
    }
    const linked = upserted.map(({ profile }) => profile.emails);
    return {
      addresses: [
        ...new Set([
          ...previous.flatMap((row) => row.emails),
          ...linked.flat(),
        ]),
      ],
      linked,
    };
  });

/* Saved only after the page's contacts are re-enriched, so a failed
   enrichment replays the page on the next sync. */
export const saveCursor = async (
  db: Db,
  account: PeopleAccount,
  source: PeopleSource,
  cursor: PeopleCursor,
  now: Date
) => {
  const state = { cursor, lastSyncedAt: now, updatedAt: now };
  await db
    .insert(googleSyncState)
    .values({
      accountId: account.accountId,
      organizationId: account.organizationId,
      resource: peopleResource(source),
      ...state,
    })
    .onConflictDoUpdate({
      target: [googleSyncState.accountId, googleSyncState.resource],
      set: state,
    });
};

/* Forgets every People profile and cursor of the account. */
export const dropPeople = (db: Db, accountId: string) =>
  db.transaction(async (tx) => {
    const removed = await tx
      .delete(peopleProfile)
      .where(eq(peopleProfile.accountId, accountId))
      .returning({ emails: peopleProfile.emails });
    await tx
      .delete(googleSyncState)
      .where(
        and(
          eq(googleSyncState.accountId, accountId),
          like(googleSyncState.resource, "people:%")
        )
      );
    return [...new Set(removed.flatMap((row) => row.emails))];
  });

export const profilesFor = async (
  db: Db,
  owner: Pick<Owner, "organizationId" | "userId">,
  addresses: readonly string[]
): Promise<ReadonlyMap<string, readonly PeopleProfile[]>> => {
  if (addresses.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({
      emails: peopleProfile.emails,
      name: peopleProfile.name,
      photoUrl: peopleProfile.photoUrl,
      company: peopleProfile.company,
      title: peopleProfile.title,
    })
    .from(peopleProfile)
    .where(
      and(
        eq(peopleProfile.organizationId, owner.organizationId),
        eq(peopleProfile.userId, owner.userId),
        sql`${peopleProfile.emails} && ${sql.param([...addresses])}::text[]`
      )
    )
    .orderBy(peopleProfile.resourceName);
  const wanted = new Set(addresses);
  const byAddress = new Map<string, PeopleProfile[]>();
  for (const row of rows) {
    for (const email of row.emails) {
      if (wanted.has(email)) {
        byAddress.set(email, [...(byAddress.get(email) ?? []), row]);
      }
    }
  }
  return byAddress;
};

/* Adds the unowned addresses of each group to the contact that owns another
   address in it. Never creates a contact. */
export const attachAddresses = async (
  db: Db,
  owner: Pick<Owner, "organizationId" | "userId">,
  known: ReadonlyMap<string, string>,
  groups: readonly (readonly string[])[]
) => {
  const attached = groups.flatMap((group) => {
    const contactId = group.map((address) => known.get(address)).find(Boolean);
    return contactId === undefined
      ? []
      : group
          .filter((address) => !known.has(address))
          .map((address) => ({ address, contactId }));
  });
  const unique = [
    ...new Map(attached.map((row) => [row.address, row])).values(),
  ];
  if (unique.length > 0) {
    await db
      .insert(contactEmail)
      .values(
        unique.map((row) => ({
          ...row,
          organizationId: owner.organizationId,
          userId: owner.userId,
        }))
      )
      .onConflictDoNothing();
  }
  return unique.map((row) => row.contactId);
};
