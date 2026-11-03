import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailMessage, mailMessageBody } from "@avazal/db/schema";
import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { Effect } from "effect";
import { toMailAccountId } from "../domain/account";
import { toMailMessageId } from "../domain/events";
import { appendEvents, lockAccount } from "./events";
import type { MailStoreShape } from "./mail-store";
import { MailBodies } from "./sealed-tables";
import { refreshThreadFacts } from "./thread-summaries";
import { viewerAccountIds } from "./viewer";

const BODY_FORMAT = 3;

const messageIds = (rows: readonly { readonly id: string }[]) =>
  rows.map((row) => toMailMessageId(row.id));

export const makeMessageBodies = Effect.gen(function* () {
  const db = yield* Database;
  const tables = yield* SealedTables;

  return {
    storeBodies: (account, bodies, now) =>
      tables
        .seal(
          MailBodies,
          bodies.map((body) => ({
            messageId: body.messageId,
            accountId: account.accountId,
            sealedText: body.text,
            sealedHtml: body.html,
            attachments: body.attachments,
            organizationId: account.organizationId,
            format: BODY_FORMAT,
          }))
        )
        .pipe(
          Effect.flatMap((rows) =>
            Effect.promise(() =>
              db.transaction(async (tx) => {
                if (rows.length === 0) {
                  return [];
                }
                await lockAccount(tx, account.accountId);
                const written = await tx
                  .insert(mailMessageBody)
                  .values(rows)
                  .onConflictDoUpdate({
                    target: mailMessageBody.messageId,
                    set: {
                      sealedText: sql`excluded.sealed_text`,
                      sealedHtml: sql`excluded.sealed_html`,
                      attachments: sql`excluded.attachments`,
                      format: sql`excluded.format`,
                    },
                  })
                  .returning({
                    messageId: mailMessageBody.messageId,
                    inserted: sql<boolean>`xmax = 0`,
                  });
                const inserted = written
                  .filter((row) => row.inserted)
                  .map(({ messageId }) => toMailMessageId(messageId));
                await tx
                  .update(mailMessage)
                  .set({ needsBody: false })
                  .where(
                    inArray(
                      mailMessage.id,
                      bodies.map((body) => body.messageId)
                    )
                  );
                const reports = bodies.filter((body) => body.deliveryReport);
                if (reports.length > 0) {
                  const reported = await tx
                    .update(mailMessage)
                    .set({ deliveryReport: true })
                    .where(
                      inArray(
                        mailMessage.id,
                        reports.map((body) => body.messageId)
                      )
                    )
                    .returning({ threadId: mailMessage.threadId });
                  await refreshThreadFacts(tx, [
                    ...new Set(reported.map((row) => row.threadId)),
                  ]);
                }
                await appendEvents(
                  tx,
                  account,
                  inserted.map((messageId) => ({
                    _tag: "message.ready" as const,
                    accountId: account.accountId,
                    messageId,
                  })),
                  now
                );
                return inserted;
              })
            )
          ),
          Effect.withSpan("MailStore.storeBodies"),
          Effect.annotateLogs({ accountId: account.accountId })
        ),
    pendingBodies: (accountId, limit) =>
      Effect.promise(() =>
        db
          .select({ id: mailMessage.id })
          .from(mailMessage)
          .where(
            and(
              eq(mailMessage.accountId, accountId),
              eq(mailMessage.needsBody, true)
            )
          )
          .orderBy(mailMessage.internalDate)
          .limit(limit)
      ).pipe(
        Effect.map(messageIds),
        Effect.withSpan("MailStore.pendingBodies"),
        Effect.annotateLogs({ accountId })
      ),
    clearPendingBodies: (accountId, ids) =>
      Effect.promise(() =>
        db
          .update(mailMessage)
          .set({ needsBody: false })
          .where(
            and(
              eq(mailMessage.accountId, accountId),
              inArray(mailMessage.id, [...ids])
            )
          )
      ).pipe(
        Effect.asVoid,
        Effect.withSpan("MailStore.clearPendingBodies"),
        Effect.annotateLogs({ accountId })
      ),
    staleBodies: (viewer, threadId) =>
      Effect.promise(() =>
        db
          .select({
            accountId: mailMessage.accountId,
            messageId: mailMessage.id,
          })
          .from(mailMessage)
          .leftJoin(
            mailMessageBody,
            eq(mailMessageBody.messageId, mailMessage.id)
          )
          .where(
            and(
              inArray(mailMessage.accountId, viewerAccountIds(db, viewer)),
              eq(mailMessage.threadId, threadId),
              or(
                isNull(mailMessageBody.messageId),
                lt(mailMessageBody.format, BODY_FORMAT)
              )
            )
          )
      ).pipe(
        Effect.map((rows) =>
          rows.map((row) => ({
            accountId: toMailAccountId(row.accountId),
            messageId: toMailMessageId(row.messageId),
          }))
        ),
        Effect.withSpan("MailStore.staleBodies"),
        Effect.annotateLogs({ threadId })
      ),
    withoutBodies: (accountId, providerMessageIds) =>
      Effect.promise(() =>
        db
          .select({ id: mailMessage.id })
          .from(mailMessage)
          .leftJoin(
            mailMessageBody,
            eq(mailMessageBody.messageId, mailMessage.id)
          )
          .where(
            and(
              eq(mailMessage.accountId, accountId),
              inArray(mailMessage.providerMessageId, [...providerMessageIds]),
              isNull(mailMessageBody.messageId)
            )
          )
      ).pipe(
        Effect.map(messageIds),
        Effect.withSpan("MailStore.withoutBodies"),
        Effect.annotateLogs({ accountId })
      ),
  } satisfies Pick<
    MailStoreShape,
    | "storeBodies"
    | "pendingBodies"
    | "clearPendingBodies"
    | "staleBodies"
    | "withoutBodies"
  >;
});
