import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailMessage, mailThread } from "@avazal/db/schema";
import {
  type MailAccountId,
  toMailAccountId,
  toMailMessageId,
} from "@avazal/schema/mail/events";
import { parseAddressList } from "@avazal/schema/mail/sending/recipient";
import { parseSearchQuery } from "@avazal/schema/search/query";
import { and, asc, eq, gt, gte, inArray, lt } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import { Array as Arr, Effect, Option } from "effect";
import type { MailStoreShape } from "../mail-store";
import { addressTag, MailMessages } from "../sealing/sealed-tables";
import { viewerAccountIds } from "../viewer";
import { hasLabel, isSent } from "./provider-labels";

const ANY_QUERY = parseSearchQuery("");
const ID_CHUNK = 5000;
const KNOWN_CANDIDATES = 20;

const listsAddress = (lists: readonly string[], address: string): boolean => {
  const wanted = address.toLowerCase();
  return lists.some((list) =>
    parseAddressList(list).some((entry) => entry.email === wanted)
  );
};

export const makeMessageLookups = Effect.gen(function* () {
  const db = yield* Database;
  const tables = yield* SealedTables;

  const firstByRfc822Id = (accountId: MailAccountId, rfc822MessageId: string) =>
    tables
      .lookup(MailMessages, "rfc822Lookup", accountId, rfc822MessageId)
      .pipe(
        Effect.flatMap((match) =>
          Effect.promise(() =>
            db
              .select({
                id: mailMessage.id,
                providerMessageId: mailMessage.providerMessageId,
                providerThreadId: mailThread.providerThreadId,
              })
              .from(mailMessage)
              .innerJoin(mailThread, eq(mailThread.id, mailMessage.threadId))
              .where(and(eq(mailMessage.accountId, accountId), match))
              .orderBy(asc(mailMessage.internalDate))
              .limit(1)
          )
        ),
        Effect.map(([row]) => Option.fromNullable(row)),
        Effect.annotateLogs({ accountId })
      );

  const candidatesFor = (
    accountId: MailAccountId,
    addresses: readonly string[],
    before: Date
  ) =>
    Effect.forEach(addresses, (address) =>
      tables.match(MailMessages, accountId, ANY_QUERY, [addressTag(address)])
    ).pipe(
      Effect.flatMap((matches) => {
        const [first, second, ...rest] = matches.map((match) =>
          db
            .select({
              accountId: mailMessage.accountId,
              providerMessageId: mailMessage.providerMessageId,
              fromAddress: mailMessage.fromAddress,
              toAddress: mailMessage.toAddress,
              ccAddress: mailMessage.ccAddress,
            })
            .from(mailMessage)
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                lt(mailMessage.internalDate, before),
                match
              )
            )
            .limit(KNOWN_CANDIDATES)
        );
        if (first === undefined) {
          return Effect.succeed([]);
        }
        return Effect.promise(() =>
          second === undefined ? first : unionAll(first, second, ...rest)
        );
      }),
      Effect.flatMap((rows) => tables.open(MailMessages, rows))
    );

  return {
    knownAddresses: (accountId, addresses, before) =>
      candidatesFor(accountId, addresses, before).pipe(
        Effect.map((rows) => {
          const lists = rows.flatMap((row) => [
            row.fromAddress,
            row.toAddress,
            row.ccAddress,
          ]);
          return new Set(
            addresses.filter((address) => listsAddress(lists, address))
          );
        }),
        Effect.withSpan("MailStore.knownAddresses"),
        Effect.annotateLogs({ accountId })
      ),
    sentAddressesSince: (accountId, since) =>
      Effect.promise(() =>
        db
          .select({
            accountId: mailMessage.accountId,
            providerMessageId: mailMessage.providerMessageId,
            toAddress: mailMessage.toAddress,
            ccAddress: mailMessage.ccAddress,
          })
          .from(mailMessage)
          .where(
            and(
              eq(mailMessage.accountId, accountId),
              isSent(mailMessage.providerLabels),
              gte(mailMessage.internalDate, since)
            )
          )
      ).pipe(
        Effect.flatMap((rows) => tables.open(MailMessages, rows)),
        Effect.map((rows) =>
          rows.map((row) => ({ to: row.toAddress, cc: row.ccAddress }))
        ),
        Effect.withSpan("MailStore.sentAddressesSince"),
        Effect.annotateLogs({ accountId })
      ),
    messageByRfc822Id: (accountId, rfc822MessageId) =>
      firstByRfc822Id(accountId, rfc822MessageId).pipe(
        Effect.map(Option.map(({ id }) => toMailMessageId(id))),
        Effect.withSpan("MailStore.messageByRfc822Id")
      ),
    sentByRfc822Id: (accountId, rfc822MessageId) =>
      firstByRfc822Id(accountId, rfc822MessageId).pipe(
        Effect.map(
          Option.map(({ providerMessageId, providerThreadId }) => ({
            providerMessageId,
            providerThreadId,
          }))
        ),
        Effect.withSpan("MailStore.sentByRfc822Id")
      ),
    messageRef: (viewer, messageId) =>
      Effect.promise(() =>
        db
          .select({
            accountId: mailMessage.accountId,
            providerMessageId: mailMessage.providerMessageId,
          })
          .from(mailMessage)
          .where(
            and(
              inArray(mailMessage.accountId, viewerAccountIds(db, viewer)),
              eq(mailMessage.id, messageId)
            )
          )
          .limit(1)
      ).pipe(
        Effect.map(([row]) =>
          Option.map(Option.fromNullable(row), (found) => ({
            accountId: toMailAccountId(found.accountId),
            providerMessageId: found.providerMessageId,
          }))
        ),
        Effect.withSpan("MailStore.messageRef"),
        Effect.annotateLogs({ messageId })
      ),
    providerIds: (accountId, messageIds) =>
      Effect.promise(() =>
        db
          .select({
            id: mailMessage.id,
            providerMessageId: mailMessage.providerMessageId,
          })
          .from(mailMessage)
          .where(
            and(
              eq(mailMessage.accountId, accountId),
              inArray(mailMessage.id, [...messageIds])
            )
          )
      ).pipe(
        Effect.map((rows) =>
          rows.map((row) => ({ ...row, id: toMailMessageId(row.id) }))
        ),
        Effect.withSpan("MailStore.providerIds"),
        Effect.annotateLogs({ accountId })
      ),
    recentProviderIds: (accountId, after) =>
      Effect.promise(() =>
        db
          .select({ providerMessageId: mailMessage.providerMessageId })
          .from(mailMessage)
          .where(
            and(
              eq(mailMessage.accountId, accountId),
              gt(mailMessage.internalDate, after)
            )
          )
      ).pipe(
        Effect.map((rows) => rows.map((row) => row.providerMessageId)),
        Effect.withSpan("MailStore.recentProviderIds"),
        Effect.annotateLogs({ accountId })
      ),
    storedProviderIds: (accountId, providerMessageIds) =>
      Effect.forEach(Arr.chunksOf(providerMessageIds, ID_CHUNK), (chunk) =>
        Effect.promise(() =>
          db
            .select({ providerMessageId: mailMessage.providerMessageId })
            .from(mailMessage)
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                inArray(mailMessage.providerMessageId, chunk)
              )
            )
        )
      ).pipe(
        Effect.map(
          (pages) => new Set(pages.flat().map((row) => row.providerMessageId))
        ),
        Effect.withSpan("MailStore.storedProviderIds"),
        Effect.annotateLogs({ accountId })
      ),
    inboxUnreadThreads: (accountId) =>
      Effect.promise(() =>
        db.$count(
          mailThread,
          and(
            eq(mailThread.accountId, accountId),
            eq(mailThread.inInbox, true),
            eq(mailThread.hasUnread, true)
          )
        )
      ).pipe(
        Effect.withSpan("MailStore.inboxUnreadThreads"),
        Effect.annotateLogs({ accountId })
      ),
    labelledProviderIds: (accountId, label) =>
      Effect.promise(() =>
        db
          .select({ providerMessageId: mailMessage.providerMessageId })
          .from(mailMessage)
          .where(
            and(
              eq(mailMessage.accountId, accountId),
              hasLabel(mailMessage.providerLabels, label)
            )
          )
      ).pipe(
        Effect.map((rows) => new Set(rows.map((row) => row.providerMessageId))),
        Effect.withSpan("MailStore.labelledProviderIds"),
        Effect.annotateLogs({ accountId, label })
      ),
  } satisfies Pick<
    MailStoreShape,
    | "storedProviderIds"
    | "inboxUnreadThreads"
    | "labelledProviderIds"
    | "knownAddresses"
    | "sentAddressesSince"
    | "messageByRfc822Id"
    | "sentByRfc822Id"
    | "messageRef"
    | "providerIds"
    | "recentProviderIds"
  >;
});
