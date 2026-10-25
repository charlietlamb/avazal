import { googleSyncState, mailAccount, peopleProfile } from "@avazal/db/schema";
import { SYNCING_STATUSES } from "@avazal/mail/account";
import { parseSearchQuery } from "@avazal/schema/search-query";
import { and, eq, inArray, like, notExists, or } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { Array as Arr, Schema } from "effect";
import type { PeopleProfile, PersonChange } from "../domain/people-merge";
import { byAddressChunks } from "./addresses";
import { insertContactEmails } from "./contacts";
import type { Db, Owner, Sealed } from "./interactions";
import { emailTag, PeopleProfiles } from "./sealed-tables";

const ANY_TEXT = parseSearchQuery("");

const profileColumns = {
  accountId: peopleProfile.accountId,
  resourceName: peopleProfile.resourceName,
  organizationId: peopleProfile.organizationId,
  emails: peopleProfile.emails,
};

export const PEOPLE_SOURCES = ["otherContacts", "connections"] as const;
export type PeopleSource = (typeof PEOPLE_SOURCES)[number];

export const peopleResource = (source: PeopleSource) => `people:${source}`;

const peopleSyncRows = (accountId: string | AnyPgColumn) =>
  and(
    eq(googleSyncState.accountId, accountId),
    like(googleSyncState.resource, "people:%")
  );

const RESOURCE_PREFIX: Record<PeopleSource, string> = {
  otherContacts: "otherContacts/",
  connections: "people/",
};

export const PeopleCursor = Schema.Struct({ syncToken: Schema.String });
export type PeopleCursor = typeof PeopleCursor.Type;
const decodeCursor = Schema.decodeUnknownOption(PeopleCursor);

const CHUNK = 1000;

const compareText = (a: string, b: string) => {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
};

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
    .where(peopleSyncRows(accountId));
  return {
    accountId,
    organizationId: row.organizationId,
    userId: row.userId,
    scope: row.scope,
    active: SYNCING_STATUSES.some((status) => status === row.status),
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
        inArray(mailAccount.status, [...SYNCING_STATUSES]),
        withoutPeople
          ? notExists(
              db
                .select()
                .from(googleSyncState)
                .where(peopleSyncRows(mailAccount.id))
            )
          : undefined
      )
    );

export interface PeopleBatch {
  readonly changes: readonly PersonChange[];
  readonly reset: boolean;
}

/* Stores one page of People changes; returns every address whose profile
   changed and the address groups each upserted profile links together. */
export const applyPeople = async (
  db: Db,
  sealed: Sealed,
  account: PeopleAccount,
  source: PeopleSource,
  batch: PeopleBatch,
  now: Date
) => {
  const upserted = [
    ...new Map(
      batch.changes.flatMap((change) =>
        change._tag === "Upserted" ? [[change.resourceName, change]] : []
      )
    ).values(),
  ];
  const rows = await sealed.seal(
    PeopleProfiles,
    upserted.map(({ resourceName, profile }) => ({
      accountId: account.accountId,
      organizationId: account.organizationId,
      userId: account.userId,
      resourceName,
      ...profile,
      updatedAt: now,
    }))
  );
  const previous = await db.transaction(async (tx) => {
    const ofAccount = eq(peopleProfile.accountId, account.accountId);
    const names = batch.changes.map((change) => change.resourceName);
    const removed = await tx
      .delete(peopleProfile)
      .where(
        and(
          ofAccount,
          batch.reset
            ? like(peopleProfile.resourceName, `${RESOURCE_PREFIX[source]}%`)
            : inArray(peopleProfile.resourceName, names)
        )
      )
      .returning(profileColumns);
    for (const chunk of Arr.chunksOf(rows, CHUNK)) {
      await tx.insert(peopleProfile).values(chunk);
    }
    return removed;
  });
  const linked = upserted.map(({ profile }) => profile.emails);
  return {
    addresses: [
      ...new Set([
        ...(await sealed.open(PeopleProfiles, previous)).flatMap(
          (row) => row.emails
        ),
        ...linked.flat(),
      ]),
    ],
    linked,
  };
};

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
export const dropPeople = async (db: Db, sealed: Sealed, accountId: string) => {
  const removed = await db.transaction(async (tx) => {
    const rows = await tx
      .delete(peopleProfile)
      .where(eq(peopleProfile.accountId, accountId))
      .returning(profileColumns);
    await tx.delete(googleSyncState).where(peopleSyncRows(accountId));
    return rows;
  });
  return [
    ...new Set(
      (await sealed.open(PeopleProfiles, removed)).flatMap((row) => row.emails)
    ),
  ];
};

const profilesWith = async (
  db: Db,
  sealed: Sealed,
  owner: Pick<Owner, "organizationId" | "userId">,
  addresses: readonly string[]
) => {
  const matches = await Promise.all(
    addresses.map((address) =>
      sealed.match(PeopleProfiles, owner.organizationId, ANY_TEXT, [
        emailTag(address),
      ])
    )
  );
  return sealed.open(
    PeopleProfiles,
    await db
      .select({
        ...profileColumns,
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
          or(...matches)
        )
      )
  );
};

export const profilesFor = async (
  db: Db,
  sealed: Sealed,
  owner: Pick<Owner, "organizationId" | "userId">,
  addresses: readonly string[]
): Promise<ReadonlyMap<string, readonly PeopleProfile[]>> => {
  if (addresses.length === 0) {
    return new Map();
  }
  const rows = [
    ...new Map(
      (
        await byAddressChunks(addresses, (chunk) =>
          profilesWith(db, sealed, owner, chunk)
        )
      ).map((row) => [`${row.accountId}/${row.resourceName}`, row])
    ).values(),
  ].toSorted((a, b) => compareText(a.resourceName, b.resourceName));
  const wanted = new Set(addresses);
  const byAddress = new Map<string, PeopleProfile[]>();
  for (const { accountId, resourceName, organizationId, ...row } of rows) {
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
  sealed: Sealed,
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
  await insertContactEmails(db, sealed, owner, unique);
  return unique.map((row) => row.contactId);
};
