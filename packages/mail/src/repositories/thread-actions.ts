import type { Database } from "@avazal/db/client";
import { mailMessage, mailPendingChange, mailThread } from "@avazal/db/schema";
import type { ThreadAction } from "@avazal/schema/mail-ai";
import type { Session } from "@avazal/schema/principal";
import { and, eq, inArray, isNotNull, type SQL, sql } from "drizzle-orm";
import type { MailAccountId } from "../domain/account";
import { type MailMessageId, toMailMessageId } from "../domain/events";
import { ACTION_EFFECTS } from "../domain/thread-actions";
import { appendEvents, lockAccount } from "./events";
import { refreshThreadFacts } from "./thread-summaries";
import { viewerAccountIds } from "./viewer";

type Db = typeof Database.Service;

export interface AppliedAction {
  readonly accountId: MailAccountId;
  readonly needsPush: boolean;
  readonly ready: readonly MailMessageId[];
}

const labelsAfter = (action: ThreadAction) => {
  const { add, remove } = ACTION_EFFECTS[action];
  const without = [...remove, ...add].reduce<SQL>(
    (labels, label) => sql`array_remove(${labels}, ${label})`,
    sql`${mailMessage.providerLabels}`
  );
  return add.reduce<SQL>(
    (labels, label) => sql`array_append(${labels}, ${label})`,
    without
  );
};

export const applyThreadAction = (
  db: Db,
  viewer: Session,
  threadId: string,
  action: ThreadAction,
  now: Date
) =>
  db.transaction(async (tx): Promise<AppliedAction | undefined> => {
    const [thread] = await tx
      .select({ accountId: mailThread.accountId })
      .from(mailThread)
      .where(
        and(
          eq(mailThread.id, threadId),
          inArray(mailThread.accountId, viewerAccountIds(tx, viewer))
        )
      );
    if (thread === undefined) {
      return;
    }
    const accountId = thread.accountId as MailAccountId;
    await lockAccount(tx, accountId);
    const effect = ACTION_EFFECTS[action];
    const messages = await tx
      .select({
        id: mailMessage.id,
        internalDate: mailMessage.internalDate,
        labels: mailMessage.providerLabels,
      })
      .from(mailMessage)
      .where(eq(mailMessage.threadId, threadId));
    const targets = effect.targets(messages).map((message) => message.id);
    if (targets.length > 0) {
      await tx
        .update(mailMessage)
        .set({ providerLabels: labelsAfter(action) })
        .where(inArray(mailMessage.id, targets));
      await refreshThreadFacts(tx, [threadId]);
      await tx
        .insert(mailPendingChange)
        .values(
          targets.map((messageId) => ({
            messageId,
            field: effect.field,
            action,
            organizationId: viewer.organizationId,
            accountId,
            requestedAt: now,
            pushedAt: null,
          }))
        )
        .onConflictDoUpdate({
          target: [mailPendingChange.messageId, mailPendingChange.field],
          set: {
            action: sql`excluded.action`,
            requestedAt: sql`excluded.requested_at`,
            pushedAt: null,
          },
        });
    }
    if (effect.stampsArchive) {
      await tx
        .update(mailThread)
        .set({ archivedAt: now })
        .where(eq(mailThread.id, threadId));
    }
    const cleared = effect.clearsArchive
      ? await tx
          .update(mailThread)
          .set({ archivedAt: null })
          .where(
            and(eq(mailThread.id, threadId), isNotNull(mailThread.archivedAt))
          )
          .returning({ id: mailThread.id })
      : [];
    const changed =
      targets.length > 0 || effect.stampsArchive || cleared.length > 0;
    if (changed) {
      await appendEvents(
        tx,
        { accountId, organizationId: viewer.organizationId },
        [{ _tag: "thread.changed", accountId, threadId }],
        now
      );
    }
    return {
      accountId,
      needsPush: targets.length > 0,
      ready: effect.readiesMessages
        ? targets.map((id) => toMailMessageId(id))
        : [],
    };
  });
