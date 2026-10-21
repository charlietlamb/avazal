import type { Database } from "@avazal/db/client";
import { mailAccount, mailDraft } from "@avazal/db/schema";
import { type MailAccountId, toMailAccountId } from "@avazal/mail/account";
import { lockAccount, type Tx } from "@avazal/mail/event-log";
import { Attachment } from "@avazal/schema/attachment";
import { DraftId, DraftStatus } from "@avazal/schema/mail-ai";
import { ProposedSlots, StoredAcceptance } from "@avazal/schema/meeting";
import { and, eq } from "drizzle-orm";
import { Schema } from "effect";
import { acceptsGenerated, isOpen } from "../domain/draft-write";
import { appendDraftEvent, type DraftRef } from "./draft-events";

type Db = typeof Database.Service;

export interface StoredDraft extends DraftRef {
  readonly acceptance: StoredAcceptance | null;
  readonly attachments: readonly Attachment[];
  readonly editedBody: string | null;
  readonly generatedAt: Date;
  readonly messageId: string;
  readonly proposedSlots: ProposedSlots | null;
  readonly regenerationFailedAt: Date | null;
  readonly status: DraftStatus;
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
  readonly proposedSlots?: ProposedSlots | null;
  readonly requestedAt: Date | undefined;
  readonly status: DraftStatus;
  readonly threadId: string;
}

const decodeStatus = Schema.decodeUnknownSync(DraftStatus);
export const encodeStatus = Schema.encodeSync(DraftStatus);
const decodeAttachments = Schema.decodeUnknownSync(Schema.Array(Attachment));
export const encodeAttachments = Schema.encodeSync(Schema.Array(Attachment));
const decodeProposedSlots = Schema.decodeUnknownSync(
  Schema.NullOr(ProposedSlots)
);
const encodeProposedSlots = Schema.encodeSync(Schema.NullOr(ProposedSlots));
const decodeAcceptance = Schema.decodeUnknownSync(
  Schema.NullOr(StoredAcceptance)
);
const encodeAcceptance = Schema.encodeSync(StoredAcceptance);

const draftColumns = {
  id: mailDraft.id,
  accountId: mailDraft.accountId,
  organizationId: mailDraft.organizationId,
  threadId: mailDraft.threadId,
  messageId: mailDraft.messageId,
  status: mailDraft.status,
  editedBody: mailDraft.editedBody,
  attachments: mailDraft.attachments,
  proposedSlots: mailDraft.proposedSlots,
  acceptance: mailDraft.acceptance,
  generatedAt: mailDraft.generatedAt,
  regenerationFailedAt: mailDraft.regenerationFailedAt,
};

const decodeDraftId = Schema.decodeUnknownSync(DraftId);

type DraftRow = {
  readonly acceptance: unknown;
  readonly attachments: unknown;
  readonly proposedSlots: unknown;
  readonly status: unknown;
} & Omit<
  StoredDraft,
  "acceptance" | "attachments" | "proposedSlots" | "status"
>;

const toStoredDraft = (row: DraftRow): StoredDraft => ({
  ...row,
  id: decodeDraftId(row.id),
  accountId: toMailAccountId(row.accountId),
  attachments: decodeAttachments(row.attachments),
  proposedSlots: decodeProposedSlots(row.proposedSlots),
  acceptance: decodeAcceptance(row.acceptance),
  status: decodeStatus(row.status),
});

export const draftForThread = (db: Db | Tx, threadId: string) =>
  db
    .select(draftColumns)
    .from(mailDraft)
    .where(eq(mailDraft.threadId, threadId))
    .then(([row]) => (row ? toStoredDraft(row as DraftRow) : undefined));

export const ownedDraft = (db: Db, userId: string, id: DraftId) =>
  db
    .select(draftColumns)
    .from(mailDraft)
    .innerJoin(mailAccount, eq(mailAccount.id, mailDraft.accountId))
    .where(and(eq(mailDraft.id, id), eq(mailAccount.userId, userId)))
    .then(([row]) => (row ? toStoredDraft(row as DraftRow) : undefined));

const lockedDraft = (tx: Tx, threadId: string) =>
  tx
    .select(draftColumns)
    .from(mailDraft)
    .where(eq(mailDraft.threadId, threadId))
    .for("update")
    .then(([row]) => (row ? toStoredDraft(row as DraftRow) : undefined));

const keepOpenDraft = async (tx: Tx, existing: StoredDraft, now: Date) => {
  await tx
    .update(mailDraft)
    .set({ regenerationFailedAt: now, updatedAt: now })
    .where(eq(mailDraft.id, existing.id));
  await appendDraftEvent(tx, existing, "draft.changed", now);
};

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
    if (write.status._tag === "Failed" && existing && isOpen(existing.status)) {
      await keepOpenDraft(tx, existing, write.now);
      return true;
    }
    const values = {
      messageId: write.messageId,
      status: encodeStatus(write.status),
      statusTag: write.status._tag,
      editedBody: null,
      ...(existing && isOpen(existing.status) ? {} : { attachments: [] }),
      proposedSlots: encodeProposedSlots(write.proposedSlots ?? null),
      ...(write.proposedSlots ? { acceptance: null } : {}),
      model: write.model,
      inputTokens: write.inputTokens,
      outputTokens: write.outputTokens,
      generatedAt: write.now,
      regenerationFailedAt: null,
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
      await appendDraftEvent(tx, write, "draft.ready", write.now);
    }
    return true;
  });

export const writeAcceptance = (
  db: Db,
  write: {
    readonly acceptance: StoredAcceptance;
    readonly draft: DraftRef;
    readonly now: Date;
  }
) =>
  db.transaction(async (tx) => {
    await tx
      .update(mailDraft)
      .set({
        acceptance: encodeAcceptance(write.acceptance),
        updatedAt: write.now,
      })
      .where(eq(mailDraft.id, write.draft.id));
    await appendDraftEvent(tx, write.draft, "draft.changed", write.now);
  });
