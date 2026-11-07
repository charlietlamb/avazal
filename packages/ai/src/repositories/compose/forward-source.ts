import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailMessage, mailMessageBody } from "@avazal/db/schema";
import {
  MailBodies,
  MailMessages,
} from "@avazal/mail/repositories/sealing/sealed-tables";
import { viewerAccountIds } from "@avazal/mail/repositories/viewer";
import type { Session } from "@avazal/schema/principal";
import { and, eq, inArray } from "drizzle-orm";
import { Effect } from "effect";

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

export const makeForwardSource = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;
  return (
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
          messageId: mailMessageBody.messageId,
          sealedText: mailMessageBody.sealedText,
        })
        .from(mailMessage)
        .leftJoin(
          mailMessageBody,
          eq(mailMessageBody.messageId, mailMessage.id)
        )
        .where(
          and(
            inArray(mailMessage.accountId, viewerAccountIds(db, viewer)),
            eq(mailMessage.id, messageId)
          )
        )
        .limit(1)
    ).pipe(
      Effect.flatMap((rows) => sealed.open(MailMessages, rows)),
      Effect.flatMap((rows) => sealed.open(MailBodies, rows)),
      Effect.map(([row]) =>
        row === undefined ? undefined : { ...row, text: row.sealedText }
      )
    );
});
