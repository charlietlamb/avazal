import type { Database } from "@avazal/db/client";
import { mailDraft } from "@avazal/db/schema";
import { toMailAccountId } from "@avazal/mail/account";
import { lockAccount } from "@avazal/mail/event-log";
import type { Attachment } from "@avazal/schema/attachment";
import type { DraftId } from "@avazal/schema/mail-ai";
import type { OutboxId } from "@avazal/schema/outbox";
import { and, eq, ne } from "drizzle-orm";
import { appendDraftEvent } from "./draft-events";
import { encodeAttachments, encodeStatus } from "./draft-rows";
import { freeToSend } from "./outbox-link";

type Db = typeof Database.Service;

export interface DraftOutboxAttach {
  readonly attachments: readonly Attachment[];
  readonly body: string;
  readonly edited: boolean;
  readonly id: DraftId;
  readonly messageId: string;
  readonly outboxId: OutboxId;
}

export interface DraftOutboxRef {
  readonly id: DraftId;
  readonly now: Date;
  readonly outboxId: OutboxId;
}

const eventColumns = {
  accountId: mailDraft.accountId,
  organizationId: mailDraft.organizationId,
  threadId: mailDraft.threadId,
};

const linked = (ref: DraftOutboxRef) =>
  and(eq(mailDraft.id, ref.id), eq(mailDraft.outboxId, ref.outboxId));

const unsent = (ref: DraftOutboxRef) =>
  and(linked(ref), ne(mailDraft.statusTag, "Sent"));

export const attachDraftOutbox = (db: Db, attach: DraftOutboxAttach) =>
  db
    .update(mailDraft)
    .set({
      outboxId: attach.outboxId,
      sendEdited: attach.edited,
      editedBody: attach.body,
      attachments: encodeAttachments(attach.attachments),
    })
    .where(
      and(
        eq(mailDraft.id, attach.id),
        eq(mailDraft.statusTag, "Ready"),
        eq(mailDraft.messageId, attach.messageId),
        freeToSend(mailDraft.outboxId)
      )
    )
    .returning({ id: mailDraft.id })
    .then((rows) => rows.length > 0);

export const completeDraftSend = (db: Db, ref: DraftOutboxRef) =>
  db.transaction(async (tx) => {
    const [draft] = await tx
      .select({ ...eventColumns, edited: mailDraft.sendEdited })
      .from(mailDraft)
      .where(unsent(ref));
    if (!draft) {
      return;
    }
    const accountId = toMailAccountId(draft.accountId);
    await lockAccount(tx, accountId);
    const status = { _tag: "Sent" as const, edited: draft.edited };
    const updated = await tx
      .update(mailDraft)
      .set({
        status: encodeStatus(status),
        statusTag: status._tag,
        updatedAt: ref.now,
      })
      .where(unsent(ref))
      .returning({ id: mailDraft.id });
    if (updated.length > 0) {
      await appendDraftEvent(
        tx,
        { ...draft, accountId },
        "draft.changed",
        ref.now
      );
    }
  });

export const releaseDraftOutbox = (db: Db, ref: DraftOutboxRef) =>
  db.transaction(async (tx) => {
    const [draft] = await tx
      .update(mailDraft)
      .set({ outboxId: null, updatedAt: ref.now })
      .where(linked(ref))
      .returning(eventColumns);
    if (draft) {
      await appendDraftEvent(
        tx,
        { ...draft, accountId: toMailAccountId(draft.accountId) },
        "draft.changed",
        ref.now
      );
    }
  });
