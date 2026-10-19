import type { Database } from "@avazal/db/client";
import { composeDraft, mailAccount } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/mail";
import {
  ComposeDraft,
  type ComposeDraftId,
  type ComposeFields,
} from "@avazal/schema/mail-ai";
import { and, asc, count, desc, eq, ne } from "drizzle-orm";

type Db = typeof Database.Service;

export interface NewComposeDraft {
  readonly accountId: string;
  readonly fields: ComposeFields;
  readonly id: ComposeDraftId;
  readonly now: Date;
}

interface DraftRow extends Omit<ComposeFields, "to" | "cc" | "bcc"> {
  readonly accountId: string;
  readonly bcc: readonly string[];
  readonly cc: readonly string[];
  readonly id: string;
  readonly to: readonly string[];
  readonly updatedAt: Date;
}

export const draftColumns = {
  id: composeDraft.id,
  accountId: composeDraft.accountId,
  to: composeDraft.to,
  cc: composeDraft.cc,
  bcc: composeDraft.bcc,
  subject: composeDraft.subject,
  body: composeDraft.body,
  updatedAt: composeDraft.updatedAt,
};

const toComposeDraft = (row: DraftRow) =>
  new ComposeDraft({ ...row, id: row.id as ComposeDraftId });

export const firstDraft = (rows: readonly DraftRow[]) => {
  const [row] = rows;
  return row === undefined ? undefined : toComposeDraft(row);
};

const fieldValues = (fields: ComposeFields) => ({
  to: [...fields.to],
  cc: [...fields.cc],
  bcc: [...fields.bcc],
  subject: fields.subject,
  body: fields.body,
});

const ownedBy = (owner: Session) =>
  and(
    eq(composeDraft.userId, owner.userId),
    eq(composeDraft.organizationId, owner.organizationId)
  );

export const ownedDraft = (owner: Session, id: ComposeDraftId) =>
  and(ownedBy(owner), eq(composeDraft.id, id));

export const listComposeDrafts = (db: Db, owner: Session) =>
  db
    .select(draftColumns)
    .from(composeDraft)
    .where(ownedBy(owner))
    .orderBy(desc(composeDraft.updatedAt), asc(composeDraft.id))
    .then((rows) => rows.map(toComposeDraft));

export const countComposeDrafts = (db: Db, owner: Session) =>
  db
    .select({ total: count() })
    .from(composeDraft)
    .where(ownedBy(owner))
    .then(([row]) => row?.total ?? 0);

export const findComposeDraft = (db: Db, owner: Session, id: ComposeDraftId) =>
  db
    .select(draftColumns)
    .from(composeDraft)
    .where(ownedDraft(owner, id))
    .then(firstDraft);

export const senderAccount = (
  db: Db,
  owner: Session,
  accountId: string | undefined
) =>
  db
    .select({ id: mailAccount.id })
    .from(mailAccount)
    .where(
      and(
        eq(mailAccount.organizationId, owner.organizationId),
        eq(mailAccount.userId, owner.userId),
        ne(mailAccount.status, "Disconnected"),
        accountId === undefined ? undefined : eq(mailAccount.id, accountId)
      )
    )
    .orderBy(asc(mailAccount.createdAt), asc(mailAccount.id))
    .limit(1)
    .then(([row]) => row?.id);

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
    .then((rows) => toComposeDraft(rows[0] as DraftRow));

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
