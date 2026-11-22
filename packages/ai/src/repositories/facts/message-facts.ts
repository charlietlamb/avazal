import { ContactEmails } from "@avazal/contacts/repositories/sealing/sealed-tables";
import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import {
  contact,
  contactEmail,
  mailAccount,
  mailMessage,
  mailMessageBody,
  user,
} from "@avazal/db/schema";
import { notDraft } from "@avazal/mail/repositories/messages/provider-labels";
import {
  MailBodies,
  MailMessages,
  type MessageHeaders,
  type StoredFile,
} from "@avazal/mail/repositories/sealing/sealed-tables";
import { and, asc, eq } from "drizzle-orm";
import { Effect } from "effect";

type Db = typeof Database.Service;

export interface StoredMessage {
  readonly attachments: readonly (typeof StoredFile)["Type"][];
  readonly ccAddress: string;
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
  readonly ownerUserId: string;
  readonly thread: readonly StoredMessage[];
  readonly threadId: string;
}

const threadMessageRows = (db: Db, threadId: string) =>
  db
    .select({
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
      messageId: mailMessageBody.messageId,
      sealedText: mailMessageBody.sealedText,
      sealedHtml: mailMessageBody.sealedHtml,
      attachments: mailMessageBody.attachments,
    })
    .from(mailMessage)
    .leftJoin(mailMessageBody, eq(mailMessageBody.messageId, mailMessage.id))
    .where(
      and(
        eq(mailMessage.threadId, threadId),
        notDraft(mailMessage.providerLabels)
      )
    )
    .orderBy(asc(mailMessage.internalDate), asc(mailMessage.id));

export const threadMessages = (
  db: Db,
  sealed: SealedTablesShape,
  threadId: string
): Effect.Effect<StoredMessage[]> =>
  Effect.promise(() => threadMessageRows(db, threadId)).pipe(
    Effect.flatMap((rows) => sealed.open(MailMessages, rows)),
    Effect.flatMap((rows) => sealed.open(MailBodies, rows)),
    Effect.map((rows) =>
      rows.map(
        ({
          accountId,
          providerMessageId,
          messageId,
          sealedText,
          sealedHtml,
          attachments,
          ...message
        }) => ({
          ...message,
          text: sealedText,
          html: sealedHtml,
          attachments: attachments ?? [],
        })
      )
    )
  );

export const storedFacts = (
  db: Db,
  sealed: SealedTablesShape,
  accountId: string,
  messageId: string
): Effect.Effect<StoredFacts | undefined> =>
  Effect.gen(function* () {
    const [row] = yield* Effect.promise(() =>
      db
        .select({
          organizationId: mailMessage.organizationId,
          threadId: mailMessage.threadId,
          ownerEmail: mailAccount.email,
          ownerName: user.name,
          ownerUserId: mailAccount.userId,
        })
        .from(mailMessage)
        .innerJoin(mailAccount, eq(mailAccount.id, mailMessage.accountId))
        .innerJoin(user, eq(user.id, mailAccount.userId))
        .where(
          and(
            eq(mailMessage.id, messageId),
            eq(mailMessage.accountId, accountId)
          )
        )
    );
    if (!row) {
      return;
    }
    const thread = yield* threadMessages(db, sealed, row.threadId);
    const message = thread.find((candidate) => candidate.id === messageId);
    if (!message) {
      return;
    }
    return {
      accountId,
      organizationId: row.organizationId,
      threadId: row.threadId,
      owner: { email: row.ownerEmail ?? "", name: row.ownerName },
      ownerUserId: row.ownerUserId,
      message,
      thread,
    };
  });

export const knownContactThreads = (
  db: Db,
  sealed: SealedTablesShape,
  account: { readonly accountId: string; readonly organizationId: string },
  email: string
) =>
  Effect.gen(function* () {
    const wanted = email.trim().toLowerCase();
    if (wanted === "") {
      return 0;
    }
    const isAddress = yield* sealed.lookup(
      ContactEmails,
      "addressLookup",
      account.organizationId,
      wanted
    );
    const [row] = yield* Effect.promise(() =>
      db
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
            eq(mailAccount.id, account.accountId),
            isAddress,
            eq(contact.hidden, false)
          )
        )
    );
    return row?.threads ?? 0;
  });
