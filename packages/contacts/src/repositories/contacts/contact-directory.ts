import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { contact, contactEmail } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { and, eq, sql } from "drizzle-orm";
import { Cache, Context, Data, Duration, Effect, Layer } from "effect";
import { ownsContact } from "../../access/contact-policy";
import { ContactEmails, Contacts } from "../sealing/sealed-tables";
import { displayName, emailColumns, STRENGTH_ORDER } from "./contacts";

const VERSION_TTL = Duration.seconds(30);
const DIRECTORY_TTL = Duration.minutes(5);
const OWNERS_CACHED = 64;
const SEARCH_LIMIT = 8;

export interface DirectoryEntry {
  readonly addresses: readonly string[];
  readonly id: string;
  readonly lastInteractionAt: number | null;
  readonly name: string | null;
  readonly strengthOrder: number;
}

export interface ContactMatch {
  readonly address: string;
  readonly id: string;
  readonly name: string | null;
}

export interface ContactDirectoryShape {
  readonly invalidate: (owner: Session) => Effect.Effect<void>;
  readonly search: (
    owner: Session,
    query: string
  ) => Effect.Effect<readonly ContactMatch[]>;
}

export class ContactDirectory extends Context.Tag(
  "@avazal/contacts/ContactDirectory"
)<ContactDirectory, ContactDirectoryShape>() {}

type OwnerKey = Readonly<Pick<Session, "organizationId" | "userId">>;

const ownerKey = (owner: Session): OwnerKey =>
  Data.struct({ organizationId: owner.organizationId, userId: owner.userId });

const latest = (...dates: readonly (Date | null)[]) => {
  const times = dates.flatMap((date) =>
    date === null ? [] : [date.getTime()]
  );
  return times.length === 0 ? null : Math.max(...times);
};

const tierOf = (entry: DirectoryEntry, address: string, query: string) => {
  const name = entry.name?.toLowerCase() ?? "";
  if (address === query) {
    return 0;
  }
  if (address.startsWith(query)) {
    return 1;
  }
  if (name.startsWith(query)) {
    return 2;
  }
  return name.includes(` ${query}`) ? 3 : undefined;
};

const bestMatch = (entry: DirectoryEntry, query: string) =>
  entry.addresses
    .flatMap((address) => {
      const tier = tierOf(entry, address, query);
      return tier === undefined ? [] : [{ address, tier }];
    })
    .toSorted((a, b) => a.tier - b.tier || compareText(a.address, b.address))
    .at(0);

const compareText = (a: string, b: string) => {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
};

const newestFirst = (a: number | null, b: number | null) => {
  if (a === b) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  return b === null ? -1 : b - a;
};

const searchDirectory = (
  entries: readonly DirectoryEntry[],
  query: string
): readonly ContactMatch[] =>
  entries
    .flatMap((entry) => {
      const best = bestMatch(entry, query);
      return best === undefined ? [] : [{ entry, ...best }];
    })
    .toSorted(
      (a, b) =>
        a.tier - b.tier ||
        a.entry.strengthOrder - b.entry.strengthOrder ||
        newestFirst(a.entry.lastInteractionAt, b.entry.lastInteractionAt)
    )
    .slice(0, SEARCH_LIMIT)
    .map(({ entry, address }) => ({ id: entry.id, name: entry.name, address }));

export const ContactDirectoryLive = Layer.effect(
  ContactDirectory,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const load = ({ organizationId, userId }: OwnerKey) =>
      Effect.gen(function* () {
        const owned = and(
          ownsContact({ organizationId, userId }),
          eq(contact.hidden, false)
        );
        const [contacts, emails] = yield* Effect.all(
          [
            Effect.promise(() =>
              db
                .select({
                  id: contact.id,
                  organizationId: contact.organizationId,
                  name: contact.name,
                  nameOverride: contact.nameOverride,
                  strength: contact.strength,
                  lastEmailedAt: contact.lastEmailedAt,
                  lastMetAt: contact.lastMetAt,
                })
                .from(contact)
                .where(owned)
            ),
            Effect.promise(() =>
              db
                .select(emailColumns)
                .from(contactEmail)
                .innerJoin(contact, eq(contact.id, contactEmail.contactId))
                .where(owned)
            ),
          ],
          { concurrency: "unbounded" }
        );
        const opened = yield* sealed.open(Contacts, contacts);
        const addresses = Map.groupBy(
          yield* sealed.open(ContactEmails, emails),
          (row) => row.contactId
        );
        return opened.map(
          (row): DirectoryEntry => ({
            id: row.id,
            name: displayName(row),
            addresses: (addresses.get(row.id) ?? []).map(
              (email) => email.address
            ),
            strengthOrder: STRENGTH_ORDER[row.strength],
            lastInteractionAt: latest(row.lastEmailedAt, row.lastMetAt),
          })
        );
      }).pipe(Effect.withSpan("ContactDirectory.load"));
    const version = ({ organizationId, userId }: OwnerKey) =>
      Effect.promise(() =>
        db
          .select({
            contacts: sql<number>`count(*)`.mapWith(Number),
            updatedAt: sql<string | null>`max(${contact.updatedAt})::text`,
            emails:
              sql<number>`(select count(*) from ${contactEmail} where ${contactEmail.organizationId} = ${organizationId} and ${contactEmail.userId} = ${userId})`.mapWith(
                Number
              ),
          })
          .from(contact)
          .where(
            and(
              eq(contact.organizationId, organizationId),
              eq(contact.userId, userId)
            )
          )
      ).pipe(
        Effect.map(([row]) => JSON.stringify(row)),
        Effect.withSpan("ContactDirectory.version")
      );
    const versions = yield* Cache.make({
      capacity: OWNERS_CACHED,
      timeToLive: VERSION_TTL,
      lookup: version,
    });
    const directories = yield* Cache.make({
      capacity: OWNERS_CACHED,
      timeToLive: DIRECTORY_TTL,
      lookup: load,
    });
    return ContactDirectory.of({
      search: (owner, query) =>
        Effect.gen(function* () {
          const key = ownerKey(owner);
          const entries = yield* directories.get(
            Data.struct({ ...key, version: yield* versions.get(key) })
          );
          return searchDirectory(entries, query);
        }),
      invalidate: (owner) => versions.invalidate(ownerKey(owner)),
    });
  })
);
