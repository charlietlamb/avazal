import { openRows, type ScopedKeyring } from "@avazal/crypto/scoped-keyring";
import type { Database } from "@avazal/db/client";
import { mailMessage, mailMessageBody } from "@avazal/db/schema";
import {
  bodyCells,
  messageCells,
  messageRowId,
} from "@avazal/mail/sealed-rows";
import { viewerAccountIds } from "@avazal/mail/viewer";
import type { Session } from "@avazal/schema/mail";
import { and, eq, inArray } from "drizzle-orm";
import { Effect } from "effect";

type Db = typeof Database.Service;

export interface StoredForwardSource {
  readonly accountId: string;
  readonly ccAddress: string;
  readonly fromAddress: string;
  readonly internalDate: Date;
  readonly providerMessageId: string;
  readonly snippet: string;
  readonly subject: string;
  readonly text: string | null;
  readonly toAddress: string;
}

export const forwardSource = (
  db: Db,
  keyring: ScopedKeyring,
  viewer: Session,
  messageId: string
): Effect.Effect<StoredForwardSource | undefined> =>
  Effect.promise(() =>
    db
      .select({
        accountId: mailMessage.accountId,
        providerMessageId: mailMessage.providerMessageId,
        fromAddress: mailMessage.fromAddress,
        toAddress: mailMessage.toAddress,
        ccAddress: mailMessage.ccAddress,
        subject: mailMessage.subject,
        snippet: mailMessage.snippet,
        internalDate: mailMessage.internalDate,
        sealedText: mailMessageBody.sealedText,
      })
      .from(mailMessage)
      .leftJoin(mailMessageBody, eq(mailMessageBody.messageId, mailMessage.id))
      .where(
        and(
          inArray(mailMessage.accountId, viewerAccountIds(db, viewer)),
          eq(mailMessage.id, messageId)
        )
      )
      .limit(1)
  ).pipe(
    Effect.flatMap((rows) =>
      openRows(
        keyring,
        rows,
        (row) => row.accountId,
        (keys, row) => ({
          accountId: row.accountId,
          providerMessageId: row.providerMessageId,
          internalDate: row.internalDate,
          ...messageCells.openSome(keys, messageRowId(row), {
            fromAddress: row.fromAddress,
            toAddress: row.toAddress,
            ccAddress: row.ccAddress,
            subject: row.subject,
            snippet: row.snippet,
          }),
          text:
            row.sealedText === null
              ? null
              : bodyCells.openSome(keys, messageId, {
                  sealedText: row.sealedText,
                }).sealedText,
        })
      )
    ),
    Effect.map(([source]) => source)
  );
