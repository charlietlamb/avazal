import type { Database } from "@avazal/db/client";
import { mailDraft } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { appendEvents, lockAccount, type Tx } from "@avazal/mail/event-log";
import {
  type DraftId,
  DraftStatus,
  type DraftStatusTag,
} from "@avazal/schema/mail-ai";
import { and, eq, inArray } from "drizzle-orm";
import { Schema } from "effect";
import { acceptsGenerated } from "../domain/draft-write";

type Db = typeof Database.Service;

export interface StoredDraft {
  readonly accountId: MailAccountId;
  readonly editedBody: string | null;
  readonly id: DraftId;
  readonly messageId: string;
  readonly organizationId: string;
  readonly status: DraftStatus;
  readonly threadId: string;
  readonly updatedAt: Date;
}

export interface GeneratedWrite {
  readonly accountId: MailAccountId;
  readonly id: DraftId;
  readonly inputTokens: number;
  readonly messageId: string;
  readonly model: string;
  readonly now: Date;
  readonly organizationId: string;
  readonly outputTokens: number;
  readonly requestedAt: Date | undefined;
  readonly status: DraftStatus;
  readonly threadId: string;
}

const decodeStatus = Schema.decodeUnknownSync(DraftStatus);
const encodeStatus = Schema.encodeSync(DraftStatus);

const draftColumns = {
  id: mailDraft.id,
  accountId: mailDraft.accountId,
  organizationId: mailDraft.organizationId,
  threadId: mailDraft.threadId,
  messageId: mailDraft.messageId,
  status: mailDraft.status,
  editedBody: mailDraft.editedBody,
  updatedAt: mailDraft.updatedAt,
};

type DraftRow = { readonly status: unknown } & Omit<StoredDraft, "status">;

const toStoredDraft = (row: DraftRow): StoredDraft => ({
  ...row,
  id: row.id as DraftId,
  accountId: row.accountId as MailAccountId,
  status: decodeStatus(row.status),
});

export const draftForThread = (db: Db | Tx, threadId: string) =>
  db
    .select(draftColumns)
    .from(mailDraft)
    .where(eq(mailDraft.threadId, threadId))
    .then(([row]) => (row ? toStoredDraft(row as DraftRow) : undefined));

export const draftById = (db: Db, organizationId: string, id: DraftId) =>
  db
    .select(draftColumns)
    .from(mailDraft)
    .where(
      and(eq(mailDraft.id, id), eq(mailDraft.organizationId, organizationId))
    )
    .then(([row]) => (row ? toStoredDraft(row as DraftRow) : undefined));

const lockedDraft = (tx: Tx, threadId: string) =>
  tx
    .select(draftColumns)
    .from(mailDraft)
    .where(eq(mailDraft.threadId, threadId))
    .for("update")
    .then(([row]) => (row ? toStoredDraft(row as DraftRow) : undefined));

export const writeGenerated = (db: Db, write: GeneratedWrite) =>
  db.transaction(async (tx) => {
    await lockAccount(tx, write.accountId);
    const existing = await lockedDraft(tx, write.threadId);
    const accepted = acceptsGenerated(
      existing && { ...existing, statusTag: existing.status._tag },
      { messageId: write.messageId, requestedAt: write.requestedAt }
    );
    if (!accepted) {
      return false;
    }
    const values = {
      messageId: write.messageId,
      status: encodeStatus(write.status),
      statusTag: write.status._tag,
      editedBody: null,
      model: write.model,
      inputTokens: write.inputTokens,
      outputTokens: write.outputTokens,
      updatedAt: write.now,
    };
    await tx
      .insert(mailDraft)
      .values({
        id: write.id,
        organizationId: write.organizationId,
        accountId: write.accountId,
        threadId: write.threadId,
        createdAt: write.now,
        ...values,
      })
      .onConflictDoUpdate({ target: mailDraft.threadId, set: values });
    if (write.status._tag === "Ready") {
      await appendEvents(
        tx,
        { accountId: write.accountId, organizationId: write.organizationId },
        [
          {
            _tag: "draft.ready",
            accountId: write.accountId,
            threadId: write.threadId,
          },
        ],
        write.now
      );
    }
    return true;
  });

export interface StatusWrite {
  readonly editedBody?: string | null;
  readonly from: readonly DraftStatusTag[];
  readonly id: DraftId;
  readonly messageId?: string;
  readonly now: Date;
  readonly status: DraftStatus;
}

export const writeStatus = (db: Db, write: StatusWrite) =>
  db
    .update(mailDraft)
    .set({
      status: encodeStatus(write.status),
      statusTag: write.status._tag,
      updatedAt: write.now,
      ...(write.editedBody === undefined
        ? {}
        : { editedBody: write.editedBody }),
      ...(write.messageId === undefined ? {} : { messageId: write.messageId }),
    })
    .where(
      and(
        eq(mailDraft.id, write.id),
        inArray(mailDraft.statusTag, [...write.from])
      )
    )
    .returning({ id: mailDraft.id })
    .then((rows) => rows.length > 0);

export const saveEditedBody = (db: Db, id: DraftId, body: string, now: Date) =>
  db
    .update(mailDraft)
    .set({ editedBody: body, updatedAt: now })
    .where(
      and(
        eq(mailDraft.id, id),
        inArray(mailDraft.statusTag, ["Ready", "Stale"])
      )
    )
    .returning({ id: mailDraft.id })
    .then((rows) => rows.length > 0);
