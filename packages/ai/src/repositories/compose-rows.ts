import type { SealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import type { Database } from "@avazal/db/client";
import { mailAccount, mailComposeDraft, user } from "@avazal/db/schema";
import { MailAccountId } from "@avazal/mail/account";
import { ComposeDrafts } from "@avazal/mail/sealed-drafts";
import {
  ComposeDraft,
  type ComposeDraftId,
  type ComposeFields,
} from "@avazal/schema/mail-ai";
import type { Session } from "@avazal/schema/principal";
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

const draftColumns = {
  id: mailComposeDraft.id,
  accountId: mailComposeDraft.accountId,
  fromAddress: mailComposeDraft.fromAddress,
  to: mailComposeDraft.to,
  cc: mailComposeDraft.cc,
  bcc: mailComposeDraft.bcc,
  subject: mailComposeDraft.subject,
  body: mailComposeDraft.body,
  attachments: mailComposeDraft.attachments,
  updatedAt: mailComposeDraft.updatedAt,
};

type StoredCompose = Pick<
  typeof mailComposeDraft.$inferSelect,
  keyof typeof draftColumns | "accountId"
>;

const openDrafts = async (
  sealed: SealedTablesAsync,
  rows: readonly StoredCompose[]
) =>
  (await sealed.open(ComposeDrafts, rows)).map(
    ({ fromAddress, ...row }) =>
      new ComposeDraft(decodeDraft({ ...row, from: fromAddress }))
  );

const firstDraft = async (
  sealed: SealedTablesAsync,
  rows: readonly StoredCompose[]
) => (await openDrafts(sealed, rows))[0];

const sealFields = async (
  sealed: SealedTablesAsync,
  draft: { readonly accountId: string; readonly id: ComposeDraftId },
  fields: ComposeFields
) => {
  const [cells] = await sealed.seal(ComposeDrafts, [
    {
      ...draft,
      fromAddress: fields.from,
      to: fields.to.map(formatAddress),
      cc: fields.cc.map(formatAddress),
      bcc: fields.bcc.map(formatAddress),
      subject: fields.subject,
      body: fields.body,
      attachments: fields.attachments,
    },
  ]);
  if (cells === undefined) {
    throw new Error("compose draft was not sealed");
  }
  return cells;
};

const ownedBy = (owner: Session) =>
  and(
    eq(mailComposeDraft.userId, owner.userId),
    eq(mailComposeDraft.organizationId, owner.organizationId)
  );

export const ownedDraft = (owner: Session, id: ComposeDraftId) =>
  and(ownedBy(owner), eq(mailComposeDraft.id, id));

const listed = (owner: Session) =>
  and(ownedBy(owner), freeToSend(mailComposeDraft.outboxId));

export const listComposeDrafts = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: Session
) =>
  openDrafts(
    sealed,
    await db
      .select(draftColumns)
      .from(mailComposeDraft)
      .where(listed(owner))
      .orderBy(desc(mailComposeDraft.updatedAt), asc(mailComposeDraft.id))
  );

export const countComposeDrafts = (db: Db, owner: Session) =>
  db
    .select({ total: count() })
    .from(mailComposeDraft)
    .where(listed(owner))
    .then(([row]) => row?.total ?? 0);

export const findComposeDraft = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: Session,
  id: ComposeDraftId
) =>
  firstDraft(
    sealed,
    await db
      .select(draftColumns)
      .from(mailComposeDraft)
      .where(ownedDraft(owner, id))
  );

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

export const insertComposeDraft = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: Session,
  draft: NewComposeDraft
) => {
  const cells = await sealFields(sealed, draft, draft.fields);
  const rows = await db
    .insert(mailComposeDraft)
    .values({
      ...cells,
      organizationId: owner.organizationId,
      userId: owner.userId,
      createdAt: draft.now,
      updatedAt: draft.now,
    })
    .returning(draftColumns);
  const [inserted] = await openDrafts(sealed, rows);
  if (inserted === undefined) {
    throw new Error("compose draft was not inserted");
  }
  return inserted;
};

export const saveComposeDraft = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: Session,
  id: ComposeDraftId,
  fields: ComposeFields,
  now: Date
) => {
  const [stored] = await db
    .select({ accountId: mailComposeDraft.accountId })
    .from(mailComposeDraft)
    .where(ownedDraft(owner, id));
  if (stored === undefined) {
    return;
  }
  const { accountId, ...cells } = await sealFields(
    sealed,
    { id, accountId: stored.accountId },
    fields
  );
  return firstDraft(
    sealed,
    await db
      .update(mailComposeDraft)
      .set({ ...cells, updatedAt: now })
      .where(
        and(ownedDraft(owner, id), eq(mailComposeDraft.accountId, accountId))
      )
      .returning(draftColumns)
  );
};

export const removeComposeDraft = (
  db: Db,
  owner: Session,
  id: ComposeDraftId
) =>
  db
    .delete(mailComposeDraft)
    .where(ownedDraft(owner, id))
    .returning({ id: mailComposeDraft.id })
    .then((rows) => rows.length > 0);
