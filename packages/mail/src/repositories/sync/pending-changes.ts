import { Database } from "@avazal/db/client";
import { mailAccount, mailMessage, mailPendingChange } from "@avazal/db/schema";
import { ThreadAction } from "@avazal/schema/mail/ai";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  notInArray,
  sql,
} from "drizzle-orm";
import { Effect, Schema } from "effect";
import { INACTIVE_STATUSES } from "../../domain/account";
import { withPendingActions } from "../../domain/thread-actions";
import type { ProviderMessage } from "../../ports/mail-provider";
import type { MailStoreShape } from "../mail-store";
import { applyThreadAction } from "../messages/thread-actions";
import { appendEvents, type Tx } from "./events";

type Db = typeof Database.Service;

export interface PendingChange {
  readonly action: ThreadAction;
  readonly field: string;
  readonly messageId: string;
  readonly providerMessageId: string;
  readonly requestedAt: Date;
  readonly threadId: string;
}

const decodeAction = Schema.decodeUnknownSync(ThreadAction);

const pendingColumns = {
  action: mailPendingChange.action,
  field: mailPendingChange.field,
  messageId: mailPendingChange.messageId,
  providerMessageId: mailMessage.providerMessageId,
  requestedAt: mailPendingChange.requestedAt,
  pushedAt: mailPendingChange.pushedAt,
  threadId: mailMessage.threadId,
};

const unpushedChanges = (db: Db, accountId: MailAccountId, limit: number) =>
  Effect.promise(() =>
    db
      .select(pendingColumns)
      .from(mailPendingChange)
      .innerJoin(mailMessage, eq(mailMessage.id, mailPendingChange.messageId))
      .where(
        and(
          eq(mailPendingChange.accountId, accountId),
          isNull(mailPendingChange.pushedAt)
        )
      )
      .orderBy(asc(mailPendingChange.requestedAt))
      .limit(limit)
  ).pipe(
    Effect.map((rows): readonly PendingChange[] =>
      rows.map((row) => ({ ...row, action: decodeAction(row.action) }))
    )
  );

const sameRequest = (changes: readonly PendingChange[]) =>
  sql`(${mailPendingChange.messageId}, ${mailPendingChange.field}, ${mailPendingChange.requestedAt}) IN (${sql.join(
    changes.map(
      (change) =>
        sql`(${change.messageId}, ${change.field}, ${change.requestedAt})`
    ),
    sql`, `
  )})`;

const markPushed = async (
  db: Db,
  changes: readonly PendingChange[],
  now: Date
) => {
  if (changes.length === 0) {
    return;
  }
  await db
    .update(mailPendingChange)
    .set({ pushedAt: now })
    .where(sameRequest(changes));
};

const dropChanges = async (
  db: Db,
  account: {
    readonly accountId: MailAccountId;
    readonly organizationId: string;
  },
  changes: readonly PendingChange[],
  now: Date
) => {
  if (changes.length === 0) {
    return;
  }
  await db.transaction(async (tx) => {
    await tx.delete(mailPendingChange).where(sameRequest(changes));
    await appendEvents(
      tx,
      account,
      [
        ...new Map(
          changes.map((change) => [change.threadId, change.action])
        ).entries(),
      ].map(([threadId, action]) => ({
        _tag: "thread.action_failed" as const,
        accountId: account.accountId,
        threadId,
        action,
      })),
      now
    );
  });
};

const accountsWithUnpushed = (db: Db, requestedBefore: Date) =>
  Effect.promise(() =>
    db
      .selectDistinct({ accountId: mailPendingChange.accountId })
      .from(mailPendingChange)
      .innerJoin(mailAccount, eq(mailAccount.id, mailPendingChange.accountId))
      .where(
        and(
          isNull(mailPendingChange.pushedAt),
          lt(mailPendingChange.requestedAt, requestedBefore),
          notInArray(mailAccount.status, [...INACTIVE_STATUSES])
        )
      )
  ).pipe(
    Effect.map((rows) => rows.map((row) => toMailAccountId(row.accountId)))
  );

const prunePushed = (db: Db, pushedBefore: Date) =>
  db
    .delete(mailPendingChange)
    .where(
      and(
        isNotNull(mailPendingChange.pushedAt),
        lt(mailPendingChange.pushedAt, pushedBefore)
      )
    );

export const withLocalIntent = async <
  H extends Pick<ProviderMessage, "providerMessageId" | "labelIds">,
>(
  tx: Tx,
  accountId: MailAccountId,
  headers: readonly H[],
  readAt: Date
): Promise<readonly H[]> => {
  if (headers.length === 0) {
    return headers;
  }
  const pending = await tx
    .select(pendingColumns)
    .from(mailPendingChange)
    .innerJoin(mailMessage, eq(mailMessage.id, mailPendingChange.messageId))
    .where(
      and(
        eq(mailPendingChange.accountId, accountId),
        inArray(
          mailMessage.providerMessageId,
          headers.map((header) => header.providerMessageId)
        )
      )
    );
  const settled = pending.filter(
    (change) => change.pushedAt !== null && change.pushedAt <= readAt
  );
  if (settled.length > 0) {
    await tx.delete(mailPendingChange).where(
      sql`(${mailPendingChange.messageId}, ${mailPendingChange.field}) IN (${sql.join(
        settled.map((change) => sql`(${change.messageId}, ${change.field})`),
        sql`, `
      )})`
    );
  }
  const intended = new Map<string, ThreadAction[]>();
  for (const change of pending) {
    if (!settled.includes(change)) {
      intended.set(change.providerMessageId, [
        ...(intended.get(change.providerMessageId) ?? []),
        decodeAction(change.action),
      ]);
    }
  }
  return headers.map((header) =>
    withPendingActions(header, intended.get(header.providerMessageId) ?? [])
  );
};

export const makePendingChanges = Effect.gen(function* () {
  const db = yield* Database;
  return {
    applyThreadAction: (viewer, threadId, action, now) =>
      Effect.promise(() =>
        applyThreadAction(db, viewer, threadId, action, now)
      ).pipe(
        Effect.withSpan("MailStore.applyThreadAction"),
        Effect.annotateLogs({ threadId, action })
      ),
    unpushedChanges: (accountId, limit) =>
      unpushedChanges(db, accountId, limit).pipe(
        Effect.withSpan("MailStore.unpushedChanges"),
        Effect.annotateLogs({ accountId })
      ),
    markPushed: (changes, now) =>
      Effect.promise(() => markPushed(db, changes, now)).pipe(
        Effect.withSpan("MailStore.markPushed"),
        Effect.annotateLogs({ changes: changes.length })
      ),
    dropChanges: (account, changes, now) =>
      Effect.promise(() => dropChanges(db, account, changes, now)).pipe(
        Effect.withSpan("MailStore.dropChanges"),
        Effect.annotateLogs({ changes: changes.length })
      ),
    accountsWithUnpushed: (requestedBefore) =>
      accountsWithUnpushed(db, requestedBefore).pipe(
        Effect.withSpan("MailStore.accountsWithUnpushed")
      ),
    prunePushed: (pushedBefore) =>
      Effect.promise(() => prunePushed(db, pushedBefore)).pipe(
        Effect.asVoid,
        Effect.withSpan("MailStore.prunePushed")
      ),
  } satisfies Pick<
    MailStoreShape,
    | "applyThreadAction"
    | "unpushedChanges"
    | "markPushed"
    | "dropChanges"
    | "accountsWithUnpushed"
    | "prunePushed"
  >;
});
