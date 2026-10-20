import type { Database } from "@avazal/db/client";
import { mailMessage, mailMessageBody } from "@avazal/db/schema";
import { viewerAccountIds } from "@avazal/mail/viewer";
import type { Session } from "@avazal/schema/mail";
import { and, eq, inArray } from "drizzle-orm";

type Db = typeof Database.Service;

export interface StoredForwardSource {
  readonly accountId: string;
  readonly ccAddress: string;
  readonly fromAddress: string;
  readonly internalDate: Date;
  readonly providerMessageId: string;
  readonly sealedText: string | null;
  readonly snippet: string;
  readonly subject: string;
  readonly toAddress: string;
}

export const forwardSource = (
  db: Db,
  viewer: Session,
  messageId: string
): Promise<StoredForwardSource | undefined> =>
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
    .then(([row]) => row);
