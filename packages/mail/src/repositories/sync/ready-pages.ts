import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailAccount, account as oauthAccount } from "@avazal/db/schema";
import { parseAddressList } from "@avazal/schema/mail/sending/recipient";
import { and, asc, eq, notInArray } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { INACTIVE_STATUSES } from "../../domain/account";
import { MailBodies, MailMessages } from "../sealing/sealed-tables";
import { gmailGrant } from "./gmail-grant";
import { pageRows, type ReadyPageRequest } from "./ready-page-rows";

const BODY_GRACE_MS = 600_000;

const settled = (row: { needsBody: boolean; syncedAt: Date }, now: Date) =>
  !row.needsBody || now.getTime() - row.syncedAt.getTime() > BODY_GRACE_MS;

const addresses = (header: string) =>
  parseAddressList(header).map(({ email, name }) => ({
    email,
    ...(name ? { name } : {}),
  }));

export const makeReadyPages = Effect.gen(function* () {
  const db = yield* Database;
  const tables = yield* SealedTables;

  return {
    mailboxes: (organizationId: string, userId: string) =>
      Effect.promise(() =>
        db
          .select({ id: mailAccount.id, email: mailAccount.email })
          .from(mailAccount)
          .innerJoin(oauthAccount, gmailGrant)
          .where(
            and(
              eq(mailAccount.organizationId, organizationId),
              eq(mailAccount.userId, userId),
              eq(mailAccount.provider, "gmail"),
              notInArray(mailAccount.status, [...INACTIVE_STATUSES])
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
              gmailAddition:
                row.gmailAddedHistoryId && row.gmailAddedGrantGeneration
                  ? {
                      historyId: row.gmailAddedHistoryId,
                      grantGeneration: row.gmailAddedGrantGeneration,
                    }
                  : null,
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
                : { at: last.syncedAtText, id: last.id },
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
