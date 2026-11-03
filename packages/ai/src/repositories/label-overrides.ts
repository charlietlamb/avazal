import type { SealedTablesShape } from "@avazal/crypto/sealed-tables";
import type { Database } from "@avazal/db/client";
import {
  mailMessage,
  smartLabelAssignment,
  smartLabelOverride,
} from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { appendEvents, lockAccount } from "@avazal/mail/event-log";
import { isInbound } from "@avazal/mail/provider-labels";
import { LabelOverrideMode, SmartLabelId } from "@avazal/schema/mail-ai";
import { and, eq, type SQL, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { LabelOverrides } from "../domain/label-questions";
import { classifiedEvent } from "./label-assignments";
import { SmartLabelOverrides } from "./sealed-tables";

type Db = typeof Database.Service;

const decodeMode = Schema.decodeUnknownSync(LabelOverrideMode);
const decodeLabelId = Schema.decodeUnknownSync(SmartLabelId);
const ALWAYS_PROBABILITY = 1;

const isSender = (
  sealed: SealedTablesShape,
  accountId: string,
  senderEmail: string
) => sealed.lookup(SmartLabelOverrides, "senderLookup", accountId, senderEmail);

export const senderLabelOverrides = (
  db: Db,
  sealed: SealedTablesShape,
  accountId: string,
  senderEmail: string
): Effect.Effect<LabelOverrides> =>
  Effect.gen(function* () {
    const sender = yield* isSender(sealed, accountId, senderEmail);
    return yield* Effect.promise(() =>
      db
        .select({
          labelId: smartLabelOverride.labelId,
          mode: smartLabelOverride.mode,
        })
        .from(smartLabelOverride)
        .where(and(eq(smartLabelOverride.accountId, accountId), sender))
        .then(
          (rows) =>
            new Map(
              rows.map((row) => [
                decodeLabelId(row.labelId),
                decodeMode(row.mode),
              ])
            )
        )
    );
  });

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

const senderMessages = (fromSender: SQL, write: SenderLabel) =>
  sql`SELECT ${mailMessage.id} FROM ${mailMessage}
    WHERE ${mailMessage.accountId} = ${write.accountId}
      AND ${isInbound(mailMessage.providerLabels)}
      AND ${fromSender}`;

export const writeSenderLabel = (
  db: Db,
  sealed: SealedTablesShape,
  fromSender: SQL,
  write: SenderLabelWrite
) =>
  Effect.gen(function* () {
    const [cells] = yield* sealed.seal(SmartLabelOverrides, [
      {
        labelId: write.labelId,
        accountId: write.accountId,
        organizationId: write.organizationId,
        senderEmail: write.senderEmail,
      },
    ]);
    if (cells === undefined) {
      return 0;
    }
    return yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await lockAccount(tx, write.accountId);
        await tx
          .insert(smartLabelOverride)
          .values({
            ...cells,
            mode: write.mode,
            createdAt: write.now,
            updatedAt: write.now,
          })
          .onConflictDoUpdate({
            target: [
              smartLabelOverride.labelId,
              smartLabelOverride.accountId,
              smartLabelOverride.senderLookup,
            ],
            set: { mode: write.mode, updatedAt: write.now },
          });
        const changed =
          write.mode === "always"
            ? await tx
                .insert(smartLabelAssignment)
                .select(
                  sql`SELECT m.id, ${write.labelId}, ${write.organizationId}, ${ALWAYS_PROBABILITY}
                FROM (${senderMessages(fromSender, write)}) m`
                )
                .onConflictDoNothing()
                .returning({ messageId: smartLabelAssignment.messageId })
            : await tx
                .delete(smartLabelAssignment)
                .where(
                  and(
                    eq(smartLabelAssignment.labelId, write.labelId),
                    sql`${smartLabelAssignment.messageId} IN (${senderMessages(fromSender, write)})`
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
      })
    );
  });

export const clearSenderLabel = (
  db: Db,
  sealed: SealedTablesShape,
  fromSender: SQL,
  clear: SenderLabel
) =>
  Effect.gen(function* () {
    const sender = yield* isSender(sealed, clear.accountId, clear.senderEmail);
    return yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx
          .delete(smartLabelOverride)
          .where(
            and(
              eq(smartLabelOverride.labelId, clear.labelId),
              eq(smartLabelOverride.accountId, clear.accountId),
              sender
            )
          );
        const rows = await tx.execute<{ id: string }>(
          sql`${senderMessages(fromSender, clear)} ORDER BY ${mailMessage.internalDate} DESC LIMIT ${RELABEL_LIMIT}`
        );
        return rows.rows.map((row) => row.id);
      })
    );
  });
