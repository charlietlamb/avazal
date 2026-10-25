import { lookupMatch } from "@avazal/crypto/blind-sql";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import type { Database } from "@avazal/db/client";
import {
  mailMessage,
  smartLabelAssignment,
  smartLabelOverride,
} from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { appendEvents, lockAccount } from "@avazal/mail/event-log";
import { LabelOverrideMode, SmartLabelId } from "@avazal/schema/mail-ai";
import { and, eq, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LabelOverrides } from "../domain/label-questions";
import { classifiedEvent } from "./label-assignments";
import { isInbound } from "./provider-labels";

type Db = typeof Database.Service;

const decodeMode = Schema.decodeUnknownSync(LabelOverrideMode);
const decodeLabelId = Schema.decodeUnknownSync(SmartLabelId);
const ALWAYS_PROBABILITY = 1;

export const senderLabelOverrides = (
  db: Db,
  accountId: string,
  senderEmail: string
): Promise<LabelOverrides> =>
  db
    .select({
      labelId: smartLabelOverride.labelId,
      mode: smartLabelOverride.mode,
    })
    .from(smartLabelOverride)
    .where(
      and(
        eq(smartLabelOverride.accountId, accountId),
        eq(smartLabelOverride.senderEmail, senderEmail)
      )
    )
    .then(
      (rows) =>
        new Map(
          rows.map((row) => [decodeLabelId(row.labelId), decodeMode(row.mode)])
        )
    );

interface SenderLabel {
  readonly accountId: MailAccountId;
  readonly labelId: SmartLabelId;
  readonly senderEmail: string;
}

export interface SenderLabelWrite extends SenderLabel {
  readonly mode: LabelOverrideMode;
  readonly now: Date;
  readonly organizationId: string;
}

const RELABEL_LIMIT = 500;

const senderMessages = (keys: ScopeKeys, write: SenderLabel) =>
  sql`SELECT ${mailMessage.id} FROM ${mailMessage}
    WHERE ${mailMessage.accountId} = ${write.accountId}
      AND ${isInbound(mailMessage.providerLabels)}
      AND ${lookupMatch(keys, mailMessage.fromLookup, write.senderEmail)}`;

export const writeSenderLabel = (
  db: Db,
  keys: ScopeKeys,
  write: SenderLabelWrite
) =>
  db.transaction(async (tx) => {
    await lockAccount(tx, write.accountId);
    await tx
      .insert(smartLabelOverride)
      .values({
        labelId: write.labelId,
        accountId: write.accountId,
        organizationId: write.organizationId,
        senderEmail: write.senderEmail,
        mode: write.mode,
        createdAt: write.now,
        updatedAt: write.now,
      })
      .onConflictDoUpdate({
        target: [
          smartLabelOverride.labelId,
          smartLabelOverride.accountId,
          smartLabelOverride.senderEmail,
        ],
        set: { mode: write.mode, updatedAt: write.now },
      });
    const changed =
      write.mode === "always"
        ? await tx
            .insert(smartLabelAssignment)
            .select(
              sql`SELECT m.id, ${write.labelId}, ${write.organizationId}, ${ALWAYS_PROBABILITY}, ${write.now.toISOString()}::timestamptz
                FROM (${senderMessages(keys, write)}) m`
            )
            .onConflictDoNothing()
            .returning({ messageId: smartLabelAssignment.messageId })
        : await tx
            .delete(smartLabelAssignment)
            .where(
              and(
                eq(smartLabelAssignment.labelId, write.labelId),
                sql`${smartLabelAssignment.messageId} IN (${senderMessages(keys, write)})`
              )
            )
            .returning({ messageId: smartLabelAssignment.messageId });
    await appendEvents(
      tx,
      { accountId: write.accountId, organizationId: write.organizationId },
      changed.map(({ messageId }) =>
        classifiedEvent(write.accountId, messageId)
      ),
      write.now
    );
    return changed.length;
  });

export const clearSenderLabel = (db: Db, keys: ScopeKeys, clear: SenderLabel) =>
  db.transaction(async (tx) => {
    await tx
      .delete(smartLabelOverride)
      .where(
        and(
          eq(smartLabelOverride.labelId, clear.labelId),
          eq(smartLabelOverride.accountId, clear.accountId),
          eq(smartLabelOverride.senderEmail, clear.senderEmail)
        )
      );
    const rows = await tx.execute<{ id: string }>(
      sql`${senderMessages(keys, clear)} ORDER BY ${mailMessage.internalDate} DESC LIMIT ${RELABEL_LIMIT}`
    );
    return rows.rows.map((row) => row.id);
  });
