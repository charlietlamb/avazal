import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  contactInteraction,
  mailAccount,
  mailMessage,
} from "@avazal/db/schema";
import { MailMessages } from "@avazal/mail/sealed-tables";
import { parseAddress, parseAddressList } from "@avazal/schema/recipient";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { Array as Arr, Effect } from "effect";
import type { ObservedInteraction } from "../domain/derive-contact";
import type { ThreadMessage } from "../domain/interaction";
import { ContactInteractions } from "./sealed-tables";

export type Db = typeof Database.Service;

export type Sealed = typeof SealedTables.Service;

export const sealedRows = SealedTables;

export interface Owner {
  readonly addresses: readonly string[];
  readonly organizationId: string;
  readonly userId: string;
}

interface StoredMail extends ThreadMessage {
  readonly bulk: boolean;
  readonly names: ReadonlyMap<string, string>;
}

const CHUNK = 1000;

export const ownerOfUser = async (
  db: Db,
  scope: { readonly organizationId: string; readonly userId: string }
): Promise<Owner> => {
  const mailboxes = await db
    .select({ email: mailAccount.email })
    .from(mailAccount)
    .where(eq(mailAccount.userId, scope.userId));
  return {
    ...scope,
    addresses: mailboxes.flatMap((row) =>
      row.email ? [row.email.toLowerCase()] : []
    ),
  };
};

export const ownerOfAccount = async (db: Db, accountId: string) => {
  const [account] = await db
    .select({
      organizationId: mailAccount.organizationId,
      userId: mailAccount.userId,
    })
    .from(mailAccount)
    .where(eq(mailAccount.id, accountId));
  return account ? ownerOfUser(db, account) : undefined;
};

export const threadsOf = async (
  db: Db,
  accountId: string,
  messageIds: readonly string[]
) => {
  const rows = await db
    .selectDistinct({ threadId: mailMessage.threadId })
    .from(mailMessage)
    .where(
      and(
        eq(mailMessage.accountId, accountId),
        inArray(mailMessage.id, [...messageIds])
      )
    );
  return rows.map((row) => row.threadId);
};

export const threadPage = async (
  db: Db,
  accountId: string,
  after: string,
  size: number
) => {
  const rows = await db
    .selectDistinct({ threadId: mailMessage.threadId })
    .from(mailMessage)
    .where(
      and(eq(mailMessage.accountId, accountId), gt(mailMessage.threadId, after))
    )
    .orderBy(asc(mailMessage.threadId))
    .limit(size);
  return rows.map((row) => row.threadId);
};

const selectThreadMail = (
  db: Db,
  accountId: string,
  threadIds: readonly string[]
) =>
  db
    .select({
      id: mailMessage.id,
      threadId: mailMessage.threadId,
      at: mailMessage.internalDate,
      accountId: mailMessage.accountId,
      providerMessageId: mailMessage.providerMessageId,
      fromAddress: mailMessage.fromAddress,
      toAddress: mailMessage.toAddress,
      ccAddress: mailMessage.ccAddress,
      headers: mailMessage.headers,
    })
    .from(mailMessage)
    .where(
      and(
        eq(mailMessage.accountId, accountId),
        inArray(mailMessage.threadId, [...threadIds]),
        sql`NOT ('DRAFT' = ANY(${mailMessage.providerLabels}))`
      )
    )
    .orderBy(asc(mailMessage.threadId), asc(mailMessage.internalDate));

const toStoredMail = (row: {
  readonly at: Date;
  readonly ccAddress: string;
  readonly fromAddress: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly id: string;
  readonly threadId: string;
  readonly toAddress: string;
}): StoredMail => {
  const parties = [
    parseAddress(row.fromAddress),
    ...parseAddressList(`${row.toAddress},${row.ccAddress}`),
  ];
  return {
    id: row.id,
    threadId: row.threadId,
    at: row.at,
    from: parseAddress(row.fromAddress).email,
    recipients: parties.slice(1).map((party) => party.email),
    bulk: row.headers["list-unsubscribe"] !== undefined,
    names: new Map(
      parties.flatMap((p) => (p.name ? [[p.email, p.name] as const] : []))
    ),
  };
};

export type ThreadMail = (
  accountId: string,
  threadIds: readonly string[]
) => Effect.Effect<readonly StoredMail[]>;

export const threadMail: Effect.Effect<
  ThreadMail,
  never,
  Database | SealedTables
> = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (accountId, threadIds) =>
    threadIds.length === 0
      ? Effect.succeed([])
      : Effect.promise(() => selectThreadMail(db, accountId, threadIds)).pipe(
          Effect.flatMap((rows) => sealed.open(MailMessages, rows)),
          Effect.map((rows) => rows.map(toStoredMail))
        );
});

export const insertInteractions = (
  db: Db,
  sealed: Sealed,
  owner: Owner,
  rows: readonly ObservedInteraction[]
) =>
  Effect.forEach(
    Arr.chunksOf(rows, CHUNK),
    (chunk) =>
      Effect.gen(function* () {
        const values = yield* sealed.seal(
          ContactInteractions,
          chunk.map(({ interaction, bulk, displayName }) => ({
            organizationId: owner.organizationId,
            userId: owner.userId,
            address: interaction.address,
            kind: interaction._tag,
            sourceId: interaction.sourceId,
            threadId: "threadId" in interaction ? interaction.threadId : null,
            at: interaction.at,
            latencyMinutes:
              interaction._tag === "Replied"
                ? interaction.latencyMinutes
                : null,
            displayName,
            bulk,
          }))
        );
        yield* Effect.promise(() =>
          db
            .insert(contactInteraction)
            .values(values)
            .onConflictDoUpdate({
              target: [
                contactInteraction.organizationId,
                contactInteraction.userId,
                contactInteraction.sourceId,
                contactInteraction.kind,
                contactInteraction.addressLookup,
              ],
              set: {
                threadId: sql`excluded.thread_id`,
                at: sql`excluded.at`,
                latencyMinutes: sql`excluded.latency_minutes`,
                displayName: sql`excluded.display_name`,
                bulk: sql`excluded.bulk`,
              },
            })
        );
      }),
    { discard: true }
  );
