import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { gmailSyncRow, googleSyncState, mailMessage } from "@avazal/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { Array as Arr, Effect, Runtime } from "effect";
import type { MailAccountId } from "../domain/account";
import {
  type MailEvent,
  type MailMessageId,
  toMailMessageId,
} from "../domain/events";
import { appendEvents, lockAccount, type Sealing, type Tx } from "./events";
import type { MailStoreShape, SyncedEvents } from "./mail-store";
import { withLocalIntent } from "./pending-changes";
import { encodeCursor, laterCursor } from "./sync-state";
import { refreshThreads } from "./thread-summaries";
import { upsertMessages } from "./upsert-messages";

const CHUNK = 500;

const batchEvents = (
  accountId: MailAccountId,
  synced: SyncedEvents,
  upserted: readonly {
    readonly id: MailMessageId;
    readonly changed: boolean;
  }[],
  deleted: readonly { readonly id: string }[]
): readonly MailEvent[] => {
  if (synced === "none") {
    return [];
  }
  if (synced === "imported") {
    return upserted.length === 0
      ? []
      : [{ _tag: "mailbox.imported", accountId, count: upserted.length }];
  }
  return [
    ...upserted
      .filter(({ changed }) => changed)
      .map(({ id }) => ({
        _tag: "message.synced" as const,
        accountId,
        messageId: id,
      })),
    ...deleted.map(({ id }) => ({
      _tag: "message.deleted" as const,
      accountId,
      messageId: toMailMessageId(id),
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

type Upserted = Awaited<ReturnType<typeof upsertMessages>>[number];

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
        const [state] = await tx
          .select({ cursor: googleSyncState.cursor })
          .from(googleSyncState)
          .where(gmailSyncRow(account.accountId))
          .for("update");
        const headers = await withLocalIntent(
          tx,
          account.accountId,
          batch.headers,
          now
        );
        const upserted: Upserted[] = [];
        for (let start = 0; start < headers.length; start += CHUNK) {
          upserted.push(
            ...(await upsertMessages(
              tx,
              sealing,
              account,
              headers.slice(start, start + CHUNK),
              newIds.slice(start, start + CHUNK),
              now,
              batch.synced === "all"
            ))
          );
        }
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
        await tx
          .update(googleSyncState)
          .set({
            ...(batch.cursor
              ? {
                  cursor: encodeCursor(
                    laterCursor(state?.cursor, batch.cursor)
                  ),
                }
              : {}),
            updatedAt: now,
          })
          .where(gmailSyncRow(account.accountId));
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
