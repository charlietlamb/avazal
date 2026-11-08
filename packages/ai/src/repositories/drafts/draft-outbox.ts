import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { mailDraft } from "@avazal/db/schema";
import { MailDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import {
  lockAccount,
  type RunEffect,
} from "@avazal/mail/repositories/sync/events";
import type { DraftId, DraftRecipients } from "@avazal/schema/mail/ai";
import type { Attachment } from "@avazal/schema/mail/content/attachment";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { and, eq, ne } from "drizzle-orm";
import { Effect } from "effect";
import { freeToSend } from "../outbox/outbox-link";
import { sealOne } from "../sealing/seal-one";
import { appendDraftEvent } from "./draft-events";

type Db = typeof Database.Service;

export interface DraftOutboxAttach {
  readonly accountId: MailAccountId;
  readonly attachments: readonly Attachment[];
  readonly body: string;
  readonly edited: boolean;
  readonly id: DraftId;
  readonly messageId: string;
  readonly outboxId: OutboxId;
  readonly recipients: DraftRecipients;
}

export interface DraftOutboxRef {
  readonly accountId: MailAccountId;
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

export const attachDraftOutbox = (
  db: Db,
  sealed: SealedTablesShape,
  attach: DraftOutboxAttach
) =>
  Effect.gen(function* () {
    const cells = yield* sealOne(sealed, MailDrafts, {
      id: attach.id,
      accountId: attach.accountId,
      editedBody: attach.body,
      attachments: attach.attachments,
      recipients: attach.recipients,
    });
    const rows = yield* Effect.promise(() =>
      db
        .update(mailDraft)
        .set({
          outboxId: attach.outboxId,
          sendEdited: attach.edited,
          editedBody: cells.editedBody,
          attachments: cells.attachments,
          recipients: cells.recipients,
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
    );
    return rows.length > 0;
  });

export const completeDraftSend = (
  db: Db,
  sealed: SealedTablesShape,
  run: RunEffect,
  ref: DraftOutboxRef
) =>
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
    const cells = await run(
      sealOne(sealed, MailDrafts, { id: ref.id, accountId, status })
    );
    const updated = await tx
      .update(mailDraft)
      .set({
        status: cells.status,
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
    await lockAccount(tx, ref.accountId);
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
