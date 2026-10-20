import type { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailMessage,
  mailMessageBody,
  user,
} from "@avazal/db/schema";
import { and, asc, count, eq, type SQL, sql } from "drizzle-orm";
import { isSent, notDraft } from "./provider-labels";

type Db = typeof Database.Service;

export interface StoredMessage {
  readonly attachments: unknown;
  readonly ccAddress: string;
  readonly deliveryReport: boolean;
  readonly fromAddress: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly id: string;
  readonly internalDate: Date;
  readonly providerLabels: readonly string[];
  readonly sealedHtml: string | null;
  readonly sealedText: string | null;
  readonly snippet: string;
  readonly subject: string;
  readonly toAddress: string;
}

export interface StoredFacts {
  readonly accountId: string;
  readonly message: StoredMessage;
  readonly organizationId: string;
  readonly owner: { readonly email: string; readonly name: string };
  readonly thread: readonly StoredMessage[];
  readonly threadId: string;
}

const messageColumns = {
  id: mailMessage.id,
  fromAddress: mailMessage.fromAddress,
  toAddress: mailMessage.toAddress,
  ccAddress: mailMessage.ccAddress,
  subject: mailMessage.subject,
  snippet: mailMessage.snippet,
  headers: mailMessage.headers,
  providerLabels: mailMessage.providerLabels,
  internalDate: mailMessage.internalDate,
  deliveryReport: mailMessage.deliveryReport,
  sealedText: mailMessageBody.sealedText,
  sealedHtml: mailMessageBody.sealedHtml,
  attachments: mailMessageBody.attachments,
};

export const threadMessages = (db: Db, threadId: string) =>
  db
    .select(messageColumns)
    .from(mailMessage)
    .leftJoin(mailMessageBody, eq(mailMessageBody.messageId, mailMessage.id))
    .where(
      and(
        eq(mailMessage.threadId, threadId),
        notDraft(mailMessage.providerLabels)
      )
    )
    .orderBy(asc(mailMessage.internalDate), asc(mailMessage.id));

export const storedFacts = async (
  db: Db,
  accountId: string,
  messageId: string
): Promise<StoredFacts | undefined> => {
  const [row] = await db
    .select({
      organizationId: mailMessage.organizationId,
      threadId: mailMessage.threadId,
      ownerEmail: mailAccount.email,
      ownerName: user.name,
    })
    .from(mailMessage)
    .innerJoin(mailAccount, eq(mailAccount.id, mailMessage.accountId))
    .innerJoin(user, eq(user.id, mailAccount.userId))
    .where(
      and(eq(mailMessage.id, messageId), eq(mailMessage.accountId, accountId))
    );
  if (!row) {
    return;
  }
  const thread = await threadMessages(db, row.threadId);
  const message = thread.find((candidate) => candidate.id === messageId);
  if (!message) {
    return;
  }
  return {
    accountId,
    organizationId: row.organizationId,
    threadId: row.threadId,
    owner: { email: row.ownerEmail ?? "", name: row.ownerName },
    message,
    thread,
  };
};

const recipientEmail = (part: SQL) =>
  sql`lower(trim(coalesce(substring(${part} from '<([^>]+)>'), ${part})))`;

export const sentToCount = async (db: Db, accountId: string, email: string) => {
  const wanted = email.trim().toLowerCase();
  if (wanted === "") {
    return 0;
  }
  const [row] = await db
    .select({ sent: count() })
    .from(mailMessage)
    .where(
      and(
        eq(mailMessage.accountId, accountId),
        isSent(mailMessage.providerLabels),
        sql`EXISTS (
          SELECT 1 FROM regexp_split_to_table(
            ${mailMessage.toAddress} || ',' || ${mailMessage.ccAddress}, ','
          ) AS part
          WHERE ${recipientEmail(sql`part`)} = ${wanted}
        )`
      )
    );
  return row?.sent ?? 0;
};
