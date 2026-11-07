import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { mailAccount, mailDraft } from "@avazal/db/schema";
import { MailDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import {
  lockAccount,
  type RunEffect,
  type Tx,
} from "@avazal/mail/repositories/sync/events";
import type {
  ProposedSlots,
  StoredAcceptance,
} from "@avazal/schema/calendar/meeting";
import {
  DraftId,
  type DraftRecipients,
  type DraftStatus,
} from "@avazal/schema/mail/ai";
import type { Attachment } from "@avazal/schema/mail/content/attachment";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import { and, eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { acceptsGenerated, isOpen } from "../../domain/drafts/draft-write";
import { sealOne } from "../sealing/seal-one";
import { appendDraftEvent, type DraftRef } from "./draft-events";

type Db = typeof Database.Service;

export interface StoredDraft extends DraftRef {
  readonly acceptance: StoredAcceptance | null;
  readonly attachments: readonly Attachment[];
  readonly editedBody: string | null;
  readonly generatedAt: Date;
  readonly messageId: string;
  readonly proposedSlots: ProposedSlots | null;
  readonly recipients: DraftRecipients | null;
  readonly regenerationFailedAt: Date | null;
  readonly status: DraftStatus;
}

export interface GeneratedWrite {
  readonly accountId: MailAccountId;
  readonly id: DraftId;
  readonly messageId: string;
  readonly model: string;
  readonly now: Date;
  readonly organizationId: string;
  readonly proposedSlots?: ProposedSlots | null;
  readonly requestedAt: Date | undefined;
  readonly status: DraftStatus;
  readonly threadId: string;
}

const draftColumns = {
  id: mailDraft.id,
  accountId: mailDraft.accountId,
  organizationId: mailDraft.organizationId,
  threadId: mailDraft.threadId,
  messageId: mailDraft.messageId,
  status: mailDraft.status,
  editedBody: mailDraft.editedBody,
  attachments: mailDraft.attachments,
  recipients: mailDraft.recipients,
  proposedSlots: mailDraft.proposedSlots,
  acceptance: mailDraft.acceptance,
  generatedAt: mailDraft.generatedAt,
  regenerationFailedAt: mailDraft.regenerationFailedAt,
};

const decodeDraftId = Schema.decodeUnknownSync(DraftId);

type DraftRow = Pick<typeof mailDraft.$inferSelect, keyof typeof draftColumns>;

const openDraft = (
  sealed: SealedTablesShape,
  rows: readonly DraftRow[]
): Effect.Effect<StoredDraft | undefined> =>
  Effect.map(sealed.open(MailDrafts, rows), ([row]) =>
    row === undefined
      ? undefined
      : {
          ...row,
          id: decodeDraftId(row.id),
          accountId: toMailAccountId(row.accountId),
        }
  );

export const draftForThread = (
  db: Db | Tx,
  sealed: SealedTablesShape,
  threadId: string
) =>
  Effect.promise(() =>
    db
      .select(draftColumns)
      .from(mailDraft)
      .where(eq(mailDraft.threadId, threadId))
  ).pipe(Effect.flatMap((rows) => openDraft(sealed, rows)));

export const ownedDraft = (
  db: Db,
  sealed: SealedTablesShape,
  userId: string,
  id: DraftId
) =>
  Effect.promise(() =>
    db
      .select(draftColumns)
      .from(mailDraft)
      .innerJoin(mailAccount, eq(mailAccount.id, mailDraft.accountId))
      .where(and(eq(mailDraft.id, id), eq(mailAccount.userId, userId)))
  ).pipe(Effect.flatMap((rows) => openDraft(sealed, rows)));

const lockedDraft = async (
  tx: Tx,
  sealed: SealedTablesShape,
  run: RunEffect,
  threadId: string
) =>
  run(
    openDraft(
      sealed,
      await tx
        .select(draftColumns)
        .from(mailDraft)
        .where(eq(mailDraft.threadId, threadId))
        .for("update")
    )
  );

const keepOpenDraft = async (tx: Tx, existing: StoredDraft, now: Date) => {
  await tx
    .update(mailDraft)
    .set({ regenerationFailedAt: now, updatedAt: now })
    .where(eq(mailDraft.id, existing.id));
  await appendDraftEvent(tx, existing, "draft.changed", now);
};

export const writeGenerated = (
  db: Db,
  sealed: SealedTablesShape,
  run: RunEffect,
  write: GeneratedWrite
) =>
  db.transaction(async (tx) => {
    await lockAccount(tx, write.accountId);
    const existing = await lockedDraft(tx, sealed, run, write.threadId);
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
    const cells = await run(
      sealOne(sealed, MailDrafts, {
        id: existing?.id ?? write.id,
        accountId: write.accountId,
        status: write.status,
        editedBody: null,
        attachments: [],
        recipients: null,
        proposedSlots: write.proposedSlots ?? null,
        acceptance: null,
      })
    );
    const values = {
      messageId: write.messageId,
      status: cells.status,
      statusTag: write.status._tag,
      editedBody: cells.editedBody,
      recipients: cells.recipients,
      proposedSlots: cells.proposedSlots,
      model: write.model,
      generatedAt: write.now,
      regenerationFailedAt: null,
      updatedAt: write.now,
    };
    if (existing) {
      await tx
        .update(mailDraft)
        .set({
          ...values,
          ...(isOpen(existing.status)
            ? {}
            : { attachments: cells.attachments }),
          ...(write.proposedSlots ? { acceptance: cells.acceptance } : {}),
        })
        .where(eq(mailDraft.id, existing.id));
    } else {
      await tx.insert(mailDraft).values({
        id: cells.id,
        organizationId: write.organizationId,
        accountId: write.accountId,
        threadId: write.threadId,
        createdAt: write.now,
        attachments: cells.attachments,
        acceptance: cells.acceptance,
        ...values,
      });
    }
    if (write.status._tag === "Ready") {
      await appendDraftEvent(tx, write, "draft.ready", write.now);
    }
    return true;
  });

export interface AcceptanceWrite {
  readonly acceptance: StoredAcceptance;
  readonly draft: DraftRef;
  readonly now: Date;
}

export const writeAcceptance = (
  db: Db,
  sealed: SealedTablesShape,
  write: AcceptanceWrite
) =>
  Effect.gen(function* () {
    const cells = yield* sealOne(sealed, MailDrafts, {
      id: write.draft.id,
      accountId: write.draft.accountId,
      acceptance: write.acceptance,
    });
    yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await lockAccount(tx, write.draft.accountId);
        const updated = await tx
          .update(mailDraft)
          .set({ acceptance: cells.acceptance, updatedAt: write.now })
          .where(eq(mailDraft.id, write.draft.id))
          .returning({ id: mailDraft.id });
        if (updated.length > 0) {
          await appendDraftEvent(tx, write.draft, "draft.changed", write.now);
        }
      })
    );
  });
