import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailMessage,
  mailMessageBody,
  mailThread,
} from "@avazal/db/schema";
import { parseAddressList } from "@avazal/schema/mail/sending/recipient";
import { and, asc, eq, gte, inArray, lt, or, sql } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SYNCING_STATUSES } from "../../domain/account";
import { notDraft } from "../messages/provider-labels";
import { MailBodies, MailMessages } from "../sealing/sealed-tables";

const SETTLE_MS = 30_000;
const BODY_GRACE_MS = 600_000;

export interface PageCursor {
  readonly at: string;
  readonly id: string;
}

export interface ReadyPageRequest {
  readonly accountId: string;
  readonly after: PageCursor | null;
  readonly limit: number;
  readonly now: Date;
  readonly since: Date;
}

const rootOf = sql<string>`(select r.provider_message_id from mail_messages r
  where r.thread_id = ${mailMessage.threadId} order by r.internal_date, r.id limit 1)`;

const afterCursor = (after: PageCursor | null) =>
  after === null
    ? undefined
    : or(
        sql`${mailMessage.syncedAt} > ${after.at}::timestamptz`,
        and(
          sql`${mailMessage.syncedAt} = ${after.at}::timestamptz`,
          sql`${mailMessage.id} > ${after.id}`
        )
      );

const settled = (row: { needsBody: boolean; syncedAt: Date }, now: Date) =>
  !row.needsBody || now.getTime() - row.syncedAt.getTime() > BODY_GRACE_MS;

const addresses = (header: string) =>
  parseAddressList(header).map(({ email, name }) => ({
    email,
    ...(name ? { name } : {}),
  }));

const pageRows = (
  db: typeof Database.Service,
  { accountId, after, limit, now, since }: ReadyPageRequest
) =>
  db
    .select({
      id: mailMessage.id,
      accountId: mailMessage.accountId,
      providerMessageId: mailMessage.providerMessageId,
      providerThreadId: mailThread.providerThreadId,
      rootId: rootOf,
      email: mailAccount.email,
      fromAddress: mailMessage.fromAddress,
      toAddress: mailMessage.toAddress,
      ccAddress: mailMessage.ccAddress,
      subject: mailMessage.subject,
      snippet: mailMessage.snippet,
      headers: mailMessage.headers,
      providerLabels: mailMessage.providerLabels,
      internalDate: mailMessage.internalDate,
      syncedAt: mailMessage.syncedAt,
      needsBody: mailMessage.needsBody,
      messageId: mailMessageBody.messageId,
      sealedText: mailMessageBody.sealedText,
    })
    .from(mailMessage)
    .innerJoin(mailThread, eq(mailThread.id, mailMessage.threadId))
    .innerJoin(mailAccount, eq(mailAccount.id, mailMessage.accountId))
    .leftJoin(mailMessageBody, eq(mailMessageBody.messageId, mailMessage.id))
    .where(
      and(
        eq(mailMessage.accountId, accountId),
        gte(mailMessage.internalDate, since),
        lt(mailMessage.syncedAt, new Date(now.getTime() - SETTLE_MS)),
        notDraft(mailMessage.providerLabels),
        afterCursor(after)
      )
    )
    .orderBy(asc(mailMessage.syncedAt), asc(mailMessage.id))
    .limit(limit);

export const makeReadyPages = Effect.gen(function* () {
  const db = yield* Database;
  const tables = yield* SealedTables;

  return {
    mailboxes: (organizationId: string, userId: string) =>
      Effect.promise(() =>
        db
          .select({ id: mailAccount.id, email: mailAccount.email })
          .from(mailAccount)
          .where(
            and(
              eq(mailAccount.organizationId, organizationId),
              eq(mailAccount.userId, userId),
              eq(mailAccount.provider, "gmail"),
              inArray(mailAccount.status, [...SYNCING_STATUSES])
            )
          )
          .orderBy(asc(mailAccount.createdAt))
      ).pipe(
        Effect.map((rows) =>
          rows.flatMap(({ id, email }) => (email ? [{ id, email }] : []))
        ),
        Effect.withSpan("ReadyPages.mailboxes")
      ),
    page: (request: ReadyPageRequest) =>
      Effect.promise(() => pageRows(db, request)).pipe(
        Effect.map((rows) => {
          const held = rows.findIndex((row) => !settled(row, request.now));
          return held === -1 ? rows : rows.slice(0, held);
        }),
        Effect.flatMap((rows) => tables.open(MailMessages, rows)),
        Effect.flatMap((rows) => tables.open(MailBodies, rows)),
        Effect.map((rows) => {
          const last = rows.at(-1);
          return {
            messages: rows.map((row) => ({
              id: row.providerMessageId,
              threadId: row.providerThreadId,
              rootId: row.rootId,
              from: addresses(row.fromAddress)[0] ?? { email: "" },
              to: addresses(row.toAddress),
              cc: addresses(row.ccAddress),
              subject: row.subject,
              labels: row.providerLabels,
              sentAt: row.internalDate.toISOString(),
              url: `https://mail.google.com/mail/u/${row.email}/#all/${row.providerThreadId}`,
              body: row.sealedText ?? row.snippet,
              headers: row.headers,
            })),
            next:
              last === undefined
                ? request.after
                : { at: last.syncedAt.toISOString(), id: last.id },
          };
        }),
        Effect.withSpan("ReadyPages.page", {
          attributes: { accountId: request.accountId },
        })
      ),
  };
});

export class ReadyPages extends Context.Tag("@avazal/mail/ReadyPages")<
  ReadyPages,
  Effect.Effect.Success<typeof makeReadyPages>
>() {}

export const ReadyPagesLive = Layer.effect(ReadyPages, makeReadyPages);
