import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { mailAccount, mailMessage, senderOverride } from "@avazal/db/schema";
import {
  hasLabel,
  isInbound,
} from "@avazal/mail/repositories/messages/provider-labels";
import type { SenderOverride } from "@avazal/schema/mail/ai";
import type { Session } from "@avazal/schema/principal";
import { and, eq, type SQL, sql } from "drizzle-orm";
import { Effect } from "effect";
import { sealOne } from "../sealing/seal-one";
import { SenderOverrides } from "../sealing/sealed-tables";

type Db = typeof Database.Service;

const isSender = (
  sealed: SealedTablesShape,
  accountId: string,
  senderEmail: string
) => sealed.lookup(SenderOverrides, "senderLookup", accountId, senderEmail);

export const overrideAction = (
  db: Db,
  sealed: SealedTablesShape,
  accountId: string,
  senderEmail: string
) =>
  Effect.gen(function* () {
    const sender = yield* isSender(sealed, accountId, senderEmail);
    const [row] = yield* Effect.promise(() =>
      db
        .select({ action: senderOverride.action })
        .from(senderOverride)
        .where(and(eq(senderOverride.accountId, accountId), sender))
    );
    return row?.action;
  });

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

export const writeOverride = (
  db: Db,
  sealed: SealedTablesShape,
  write: OverrideWrite
) =>
  Effect.gen(function* () {
    const action = write.action;
    if (action === null) {
      const sender = yield* isSender(
        sealed,
        write.accountId,
        write.senderEmail
      );
      yield* Effect.promise(() =>
        db
          .delete(senderOverride)
          .where(and(eq(senderOverride.accountId, write.accountId), sender))
      );
      return;
    }
    const cells = yield* sealOne(sealed, SenderOverrides, {
      organizationId: write.organizationId,
      accountId: write.accountId,
      senderEmail: write.senderEmail,
    });
    yield* Effect.promise(() =>
      db
        .insert(senderOverride)
        .values({
          ...cells,
          action,
          createdAt: write.now,
          updatedAt: write.now,
        })
        .onConflictDoUpdate({
          target: [senderOverride.accountId, senderOverride.senderLookup],
          set: { action, updatedAt: write.now },
        })
    );
  });

const OPEN_THREAD_LIMIT = 200;

export const latestInboundFromSender = (
  db: Db,
  fromSender: SQL,
  accountId: string
) =>
  db
    .execute<{ id: string }>(
      sql`
      SELECT latest.id FROM mail_threads t
      JOIN LATERAL (
        SELECT ${mailMessage.id} AS id,
          ${fromSender} AS from_sender
        FROM ${mailMessage}
        WHERE ${mailMessage.threadId} = t.id AND ${isInbound(mailMessage.providerLabels)}
        ORDER BY ${mailMessage.internalDate} DESC LIMIT 1
      ) latest ON true
      WHERE t.account_id = ${accountId}
        AND latest.from_sender
        AND EXISTS (
          SELECT 1 FROM mail_messages i
          WHERE i.thread_id = t.id AND ${hasLabel(sql`i.provider_labels`, "INBOX")}
        )
      ORDER BY t.last_message_at DESC
      LIMIT ${OPEN_THREAD_LIMIT}`
    )
    .then((result) => result.rows.map((row) => row.id));
