import type { Database } from "@avazal/db/client";
import { mailMessage, mailMessageBody } from "@avazal/db/schema";
import { and, eq } from "drizzle-orm";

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
  organizationId: string,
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
        eq(mailMessage.organizationId, organizationId),
        eq(mailMessage.id, messageId)
      )
    )
    .limit(1)
    .then(([row]) => row);
