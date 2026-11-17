import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { mailMessage, mailMessageBody } from "@avazal/db/schema";
import { isSent } from "@avazal/mail/repositories/messages/provider-labels";
import {
  MailBodies,
  MailMessages,
} from "@avazal/mail/repositories/sealing/sealed-tables";
import { and, desc, eq, lt, ne, or } from "drizzle-orm";
import { Array as Arr, Effect, Option, Stream } from "effect";

type Db = typeof Database.Service;

const OWNER_REPLY_CANDIDATES = 30;
const PAGE = 100;
const ROUNDS = 5;

export interface OwnerReply {
  readonly at: Date;
  readonly text: string;
  readonly threadId: string;
  readonly to: string;
}

interface Cursor {
  readonly at: Date;
  readonly id: string;
}

const sentPage = (
  db: Db,
  accountId: string,
  excludeThreadId: string,
  before: Cursor | undefined
) =>
  db
    .select({
      id: mailMessage.id,
      accountId: mailMessage.accountId,
      providerMessageId: mailMessage.providerMessageId,
      at: mailMessage.internalDate,
      threadId: mailMessage.threadId,
      toAddress: mailMessage.toAddress,
      headers: mailMessage.headers,
      messageId: mailMessageBody.messageId,
      sealedText: mailMessageBody.sealedText,
    })
    .from(mailMessage)
    .innerJoin(mailMessageBody, eq(mailMessageBody.messageId, mailMessage.id))
    .where(
      and(
        eq(mailMessage.accountId, accountId),
        ne(mailMessage.threadId, excludeThreadId),
        isSent(mailMessage.providerLabels),
        before === undefined
          ? undefined
          : or(
              lt(mailMessage.internalDate, before.at),
              and(
                eq(mailMessage.internalDate, before.at),
                lt(mailMessage.id, before.id)
              )
            )
      )
    )
    .orderBy(desc(mailMessage.internalDate), desc(mailMessage.id))
    .limit(PAGE);

const openReplies = (
  sealed: SealedTablesShape,
  rows: readonly Awaited<ReturnType<typeof sentPage>>[number][]
) =>
  Effect.gen(function* () {
    const replies = (yield* sealed.open(MailMessages, rows)).filter(
      (row) => (row.headers["in-reply-to"] ?? "") !== ""
    );
    return (yield* sealed.open(MailBodies, replies)).map(
      (row): OwnerReply => ({
        at: row.at,
        threadId: row.threadId,
        to: row.toAddress,
        text: row.sealedText,
      })
    );
  });

export const ownerReplies = (
  db: Db,
  sealed: SealedTablesShape,
  accountId: string,
  excludeThreadId: string
): Effect.Effect<readonly OwnerReply[]> =>
  Stream.paginateEffect(undefined as Cursor | undefined, (before) =>
    Effect.promise(() => sentPage(db, accountId, excludeThreadId, before)).pipe(
      Effect.flatMap((rows) =>
        Effect.map(openReplies(sealed, rows), (replies) => {
          const last = rows.at(-1);
          return [
            replies,
            last !== undefined && rows.length === PAGE
              ? Option.some({ at: last.at, id: last.id })
              : Option.none(),
          ] as const;
        })
      )
    )
  ).pipe(
    Stream.take(ROUNDS),
    Stream.flattenIterables,
    Stream.take(OWNER_REPLY_CANDIDATES),
    Stream.runCollect,
    Effect.map(Arr.fromIterable)
  );
