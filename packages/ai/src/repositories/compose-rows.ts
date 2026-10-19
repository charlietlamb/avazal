import type { Database } from "@avazal/db/client";
import { composeDraft, mailAccount, user } from "@avazal/db/schema";
import { MailAccountId } from "@avazal/mail/account";
import { Attachment } from "@avazal/schema/attachment";
import type { Session } from "@avazal/schema/mail";
import {
  ComposeDraft,
  type ComposeDraftId,
  type ComposeFields,
} from "@avazal/schema/mail-ai";
import { formatAddress, Recipient } from "@avazal/schema/recipient";
import { and, asc, count, desc, eq, isNotNull, ne } from "drizzle-orm";
import { Schema } from "effect";
import { freeToSend } from "./outbox-link";

type Db = typeof Database.Service;

export interface NewComposeDraft {
  readonly accountId: MailAccountId;
  readonly fields: ComposeFields;
  readonly id: ComposeDraftId;
  readonly now: Date;
}

const SenderMailbox = Schema.Struct({
  id: MailAccountId,
  address: Recipient,
});
export type SenderMailbox = typeof SenderMailbox.Type;

const decodeDraft = Schema.decodeUnknownSync(
  Schema.Struct({ ...ComposeDraft.fields, updatedAt: Schema.DateFromSelf })
);
const decodeSender = Schema.decodeUnknownSync(SenderMailbox);
const encodeAttachments = Schema.encodeSync(Schema.Array(Attachment));

const draftColumns = {
  id: composeDraft.id,
  accountId: composeDraft.accountId,
  from: composeDraft.fromAddress,
  to: composeDraft.to,
  cc: composeDraft.cc,
  bcc: composeDraft.bcc,
  subject: composeDraft.subject,
  body: composeDraft.body,
  attachments: composeDraft.attachments,
  updatedAt: composeDraft.updatedAt,
};

const toComposeDraft = (row: unknown) => new ComposeDraft(decodeDraft(row));

const firstDraft = (rows: readonly unknown[]) => {
  const [row] = rows;
  return row === undefined ? undefined : toComposeDraft(row);
};

const fieldValues = (fields: ComposeFields) => ({
  fromAddress: fields.from,
  to: fields.to.map(formatAddress),
  cc: fields.cc.map(formatAddress),
  bcc: fields.bcc.map(formatAddress),
  subject: fields.subject,
  body: fields.body,
  attachments: encodeAttachments(fields.attachments),
});

const ownedBy = (owner: Session) =>
  and(
    eq(composeDraft.userId, owner.userId),
    eq(composeDraft.organizationId, owner.organizationId)
  );

export const ownedDraft = (owner: Session, id: ComposeDraftId) =>
  and(ownedBy(owner), eq(composeDraft.id, id));

const listed = (owner: Session) =>
  and(ownedBy(owner), freeToSend(composeDraft.outboxId));

export const listComposeDrafts = (db: Db, owner: Session) =>
  db
    .select(draftColumns)
    .from(composeDraft)
    .where(listed(owner))
    .orderBy(desc(composeDraft.updatedAt), asc(composeDraft.id))
    .then((rows) => rows.map(toComposeDraft));

export const countComposeDrafts = (db: Db, owner: Session) =>
  db
    .select({ total: count() })
    .from(composeDraft)
    .where(listed(owner))
    .then(([row]) => row?.total ?? 0);

export const findComposeDraft = (db: Db, owner: Session, id: ComposeDraftId) =>
  db
    .select(draftColumns)
    .from(composeDraft)
    .where(ownedDraft(owner, id))
    .then(firstDraft);

export const senderMailbox = (
  db: Db,
  owner: Session,
  accountId: string | undefined
) =>
  db
    .select({ id: mailAccount.id, email: mailAccount.email, name: user.name })
    .from(mailAccount)
    .innerJoin(user, eq(user.id, mailAccount.userId))
    .where(
      and(
        eq(mailAccount.organizationId, owner.organizationId),
        eq(mailAccount.userId, owner.userId),
        ne(mailAccount.status, "Disconnected"),
        isNotNull(mailAccount.email),
        accountId === undefined ? undefined : eq(mailAccount.id, accountId)
      )
    )
    .orderBy(asc(mailAccount.createdAt), asc(mailAccount.id))
    .limit(1)
    .then(([row]) =>
      row === undefined
        ? undefined
        : decodeSender({
            id: row.id,
            address: { email: row.email, name: row.name },
          })
    );

export const insertComposeDraft = (
  db: Db,
  owner: Session,
  draft: NewComposeDraft
) =>
  db
    .insert(composeDraft)
    .values({
      id: draft.id,
      organizationId: owner.organizationId,
      userId: owner.userId,
      accountId: draft.accountId,
      ...fieldValues(draft.fields),
      createdAt: draft.now,
      updatedAt: draft.now,
    })
    .returning(draftColumns)
    .then((rows) => toComposeDraft(rows[0]));

export const saveComposeDraft = (
  db: Db,
  owner: Session,
  id: ComposeDraftId,
  fields: ComposeFields,
  now: Date
) =>
  db
    .update(composeDraft)
    .set({ ...fieldValues(fields), updatedAt: now })
    .where(ownedDraft(owner, id))
    .returning(draftColumns)
    .then(firstDraft);

export const removeComposeDraft = (
  db: Db,
  owner: Session,
  id: ComposeDraftId
) =>
  db
    .delete(composeDraft)
    .where(ownedDraft(owner, id))
    .returning({ id: composeDraft.id })
    .then((rows) => rows.length > 0);
