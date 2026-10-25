import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import type { Database } from "@avazal/db/client";
import {
  contact,
  contactEmail,
  mailAccount,
  mailMessage,
  mailMessageBody,
  user,
} from "@avazal/db/schema";
import {
  bodyCells,
  type MessageHeaders,
  messageCells,
  messageRowId,
  type StoredFile,
} from "@avazal/mail/sealed-rows";
import { and, asc, eq } from "drizzle-orm";
import { notDraft } from "./provider-labels";

type Db = typeof Database.Service;

export interface StoredMessage {
  readonly attachments: readonly (typeof StoredFile)["Type"][];
  readonly ccAddress: string;
  readonly deliveryReport: boolean;
  readonly fromAddress: string;
  readonly headers: MessageHeaders;
  readonly html: string | null;
  readonly id: string;
  readonly internalDate: Date;
  readonly providerLabels: readonly string[];
  readonly snippet: string;
  readonly subject: string;
  readonly text: string | null;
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
  accountId: mailMessage.accountId,
  providerMessageId: mailMessage.providerMessageId,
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

export const threadMessageRows = (db: Db, threadId: string) =>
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

export type StoredMessageRow = Awaited<
  ReturnType<typeof threadMessageRows>
>[number];

const openBody = (
  keys: ScopeKeys,
  row: StoredMessageRow
): Pick<StoredMessage, "attachments" | "html" | "text"> => {
  if (row.sealedText === null || row.attachments === null) {
    return { text: null, html: null, attachments: [] };
  }
  const body = bodyCells.open(keys, row.id, {
    sealedText: row.sealedText,
    sealedHtml: row.sealedHtml,
    attachments: row.attachments,
  });
  return {
    text: body.sealedText,
    html: body.sealedHtml,
    attachments: body.attachments,
  };
};

export const openStoredMessage = (
  keys: ScopeKeys,
  row: StoredMessageRow
): StoredMessage => ({
  id: row.id,
  ...messageCells.open(keys, messageRowId(row), row),
  providerLabels: row.providerLabels,
  internalDate: row.internalDate,
  deliveryReport: row.deliveryReport,
  ...openBody(keys, row),
});

export const threadMessages = (db: Db, keys: ScopeKeys, threadId: string) =>
  threadMessageRows(db, threadId).then((rows) =>
    rows.map((row) => openStoredMessage(keys, row))
  );

export const storedFacts = async (
  db: Db,
  keys: ScopeKeys,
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
  const thread = await threadMessages(db, keys, row.threadId);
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

export const knownContactThreads = async (
  db: Db,
  accountId: string,
  email: string
) => {
  const wanted = email.trim().toLowerCase();
  if (wanted === "") {
    return 0;
  }
  const [row] = await db
    .select({ threads: contact.threadCount })
    .from(contactEmail)
    .innerJoin(contact, eq(contact.id, contactEmail.contactId))
    .innerJoin(
      mailAccount,
      and(
        eq(mailAccount.userId, contactEmail.userId),
        eq(mailAccount.organizationId, contactEmail.organizationId)
      )
    )
    .where(
      and(
        eq(mailAccount.id, accountId),
        eq(contactEmail.address, wanted),
        eq(contact.hidden, false)
      )
    );
  return row?.threads ?? 0;
};
