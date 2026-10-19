import type { Database } from "@avazal/db/client";
import { mailMessage, mailMessageBody } from "@avazal/db/schema";
import { and, desc, eq, ne, sql } from "drizzle-orm";

type Db = typeof Database.Service;

const OWNER_REPLY_CANDIDATES = 30;

export interface SealedReply {
  readonly at: Date;
  readonly sealedText: string;
  readonly threadId: string;
  readonly to: string;
}

export const ownerReplies = (
  db: Db,
  accountId: string,
  excludeThreadId: string
): Promise<readonly SealedReply[]> =>
  db
    .select({
      at: mailMessage.internalDate,
      sealedText: mailMessageBody.sealedText,
      threadId: mailMessage.threadId,
      to: mailMessage.toAddress,
    })
    .from(mailMessage)
    .innerJoin(mailMessageBody, eq(mailMessageBody.messageId, mailMessage.id))
    .where(
      and(
        eq(mailMessage.accountId, accountId),
        ne(mailMessage.threadId, excludeThreadId),
        sql`'SENT' = ANY(${mailMessage.providerLabels})`,
        sql`coalesce(${mailMessage.headers}->>'in-reply-to', '') <> ''`
      )
    )
    .orderBy(desc(mailMessage.internalDate))
    .limit(OWNER_REPLY_CANDIDATES);
