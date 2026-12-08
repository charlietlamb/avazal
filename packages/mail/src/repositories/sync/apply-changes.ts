import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailMessage,
  account as oauthAccount,
} from "@avazal/db/schema";
import {
  MAIL_EVENT_THREADS,
  type MailAccountId,
  type MailEvent,
  toMailMessageId,
} from "@avazal/schema/mail/events";
import { and, eq, inArray } from "drizzle-orm";
import { Array as Arr, Effect, Runtime } from "effect";
import type { MailStoreShape, SyncedEvents } from "../mail-store";
import { refreshThreads } from "../messages/thread-summaries";
import { appendEvents, lockAccount, type Sealing, type Tx } from "./events";
import { inboundGmailAdditions } from "./gmail-additions";
import { gmailGrant } from "./gmail-grant";
import { withLocalIntent } from "./pending-changes";
import { cursorAdvances, encodeCursor } from "./sync-state";
import {
  relabelMessages,
  type UpsertedMessage,
  upsertMessages,
} from "./upsert-messages";

const CHUNK = 500;
const batchEvents = (
  accountId: MailAccountId,
  synced: SyncedEvents,
  upserted: readonly UpsertedMessage[],
  deleted: readonly { readonly id: string; readonly threadId: string }[]
): readonly MailEvent[] => {
  if (synced === "none") {
    return [];
  }
  if (synced === "imported") {
    return upserted.length === 0
      ? []
      : [{ _tag: "mailbox.imported", accountId, count: upserted.length }];
  }
  const relabeled = upserted.filter(({ change }) => change === "labels");
  const relabeledThreads = [
    ...new Set(relabeled.map(({ threadId }) => threadId)),
  ];
  return [
    ...upserted
      .filter(({ change }) => change === "content")
      .map(({ id, threadId }) => ({
        _tag: "message.synced" as const,
        accountId,
        messageId: id,
        threadId,
      })),
    ...(relabeled.length === 0
      ? []
      : [
          {
            _tag: "mailbox.relabeled" as const,
            accountId,
            count: relabeled.length,
            ...(relabeledThreads.length <= MAIL_EVENT_THREADS
              ? { threadIds: relabeledThreads }
              : {}),
          },
        ]),
    ...deleted.map(({ id, threadId }) => ({
      _tag: "message.deleted" as const,
      accountId,
      messageId: toMailMessageId(id),
      threadId,
    })),
  ];
};

const deleteMessages = async (
  tx: Tx,
  accountId: MailAccountId,
  providerMessageIds: readonly string[]
) => {
  const deleted: { id: string; threadId: string }[] = [];
  for (const chunk of Arr.chunksOf(providerMessageIds, CHUNK)) {
    deleted.push(
      ...(await tx
        .delete(mailMessage)
        .where(
          and(
            eq(mailMessage.accountId, accountId),
            inArray(mailMessage.providerMessageId, chunk)
          )
        )
        .returning({ id: mailMessage.id, threadId: mailMessage.threadId }))
    );
  }
  return deleted;
};

export const makeApplyChanges = Effect.gen(function* () {
  const db = yield* Database;
  const sealing: Sealing = {
    sealed: yield* SealedTables,
    run: Runtime.runPromise(yield* Effect.runtime<never>()),
  };

  const applyChanges: MailStoreShape["applyChanges"] = (
    account,
    batch,
    newIds,
    now
  ) =>
    Effect.promise(() =>
      db.transaction(async (tx) => {
        await lockAccount(tx, account.accountId);
        const [state] = batch.cursor
          ? await tx
              .select({
                cursor: mailAccount.syncCursor,
                provider: mailAccount.provider,
                status: mailAccount.status,
                backfillCompletedAt: mailAccount.backfillCompletedAt,
                grantId: oauthAccount.id,
                organizationId: mailAccount.organizationId,
                updatedAt: mailAccount.updatedAt,
              })
              .from(mailAccount)
              .leftJoin(oauthAccount, gmailGrant)
              .where(eq(mailAccount.id, account.accountId))
              .for("update", { of: mailAccount })
          : [];
        const additions = inboundGmailAdditions(batch, now, state, account);
        const headers = await withLocalIntent(
          tx,
          account.accountId,
          batch.headers,
          now
        );
        const upserted: UpsertedMessage[] = [];
        for (let start = 0; start < headers.length; start += CHUNK) {
          upserted.push(
            ...(await upsertMessages(
              tx,
              sealing,
              account,
              headers.slice(start, start + CHUNK),
              newIds.slice(start, start + CHUNK),
              now,
              batch.synced === "all",
              additions
            ))
          );
        }
        upserted.push(
          ...(await relabelMessages(tx, sealing, account, batch.relabeled, now))
        );
        const deleted = await deleteMessages(
          tx,
          account.accountId,
          batch.deleted
        );
        await refreshThreads(tx, sealing, [
          ...new Set([...upserted, ...deleted].map((row) => row.threadId)),
        ]);
        await appendEvents(
          tx,
          account,
          batchEvents(account.accountId, batch.synced, upserted, deleted),
          now
        );
        if (batch.cursor && cursorAdvances(state?.cursor, batch.cursor)) {
          await tx
            .update(mailAccount)
            .set({ syncCursor: encodeCursor(batch.cursor) })
            .where(eq(mailAccount.id, account.accountId));
        }
        return upserted.map(({ id, providerMessageId }) => ({
          id,
          providerMessageId,
        }));
      })
    ).pipe(
      Effect.withSpan("MailStore.applyChanges"),
      Effect.annotateLogs({ accountId: account.accountId })
    );

  return { applyChanges };
});
