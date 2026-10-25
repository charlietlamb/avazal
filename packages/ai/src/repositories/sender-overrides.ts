import { lookupMatch } from "@avazal/crypto/blind-sql";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import type { Database } from "@avazal/db/client";
import { mailAccount, mailMessage, senderOverride } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/mail";
import type { SenderOverride } from "@avazal/schema/mail-ai";
import { and, eq, sql } from "drizzle-orm";
import { isInbound } from "./provider-labels";

type Db = typeof Database.Service;

export const overrideAction = (
  db: Db,
  accountId: string,
  senderEmail: string
) =>
  db
    .select({ action: senderOverride.action })
    .from(senderOverride)
    .where(
      and(
        eq(senderOverride.accountId, accountId),
        eq(senderOverride.senderEmail, senderEmail)
      )
    )
    .then(([row]) => row?.action);

export const accountOrganization = (
  db: Db,
  owner: Session,
  accountId: string
) =>
  db
    .select({ organizationId: mailAccount.organizationId })
    .from(mailAccount)
    .where(
      and(
        eq(mailAccount.id, accountId),
        eq(mailAccount.organizationId, owner.organizationId),
        eq(mailAccount.userId, owner.userId)
      )
    )
    .then(([row]) => row?.organizationId);

export interface OverrideWrite {
  readonly accountId: string;
  readonly action: SenderOverride | null;
  readonly now: Date;
  readonly organizationId: string;
  readonly senderEmail: string;
}

export const writeOverride = async (db: Db, write: OverrideWrite) => {
  if (write.action === null) {
    await db
      .delete(senderOverride)
      .where(
        and(
          eq(senderOverride.accountId, write.accountId),
          eq(senderOverride.senderEmail, write.senderEmail)
        )
      );
    return;
  }
  await db
    .insert(senderOverride)
    .values({
      organizationId: write.organizationId,
      accountId: write.accountId,
      senderEmail: write.senderEmail,
      action: write.action,
      createdAt: write.now,
      updatedAt: write.now,
    })
    .onConflictDoUpdate({
      target: [senderOverride.accountId, senderOverride.senderEmail],
      set: { action: write.action, updatedAt: write.now },
    });
};

const OPEN_THREAD_LIMIT = 200;

export const latestInboundFromSender = (
  db: Db,
  keys: ScopeKeys,
  accountId: string,
  senderEmail: string
) =>
  db
    .execute<{ id: string }>(
      sql`
      SELECT latest.id FROM mail_threads t
      JOIN LATERAL (
        SELECT ${mailMessage.id} AS id,
          ${lookupMatch(keys, mailMessage.fromLookup, senderEmail)} AS from_sender
        FROM ${mailMessage}
        WHERE ${mailMessage.threadId} = t.id AND ${isInbound(mailMessage.providerLabels)}
        ORDER BY ${mailMessage.internalDate} DESC LIMIT 1
      ) latest ON true
      WHERE t.account_id = ${accountId}
        AND latest.from_sender
        AND EXISTS (
          SELECT 1 FROM mail_messages i
          WHERE i.thread_id = t.id AND 'INBOX' = ANY(i.provider_labels)
        )
      ORDER BY t.last_message_at DESC
      LIMIT ${OPEN_THREAD_LIMIT}`
    )
    .then((result) => result.rows.map((row) => row.id));
