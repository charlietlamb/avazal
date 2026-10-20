import type { Database } from "@avazal/db/client";
import { mailDraft } from "@avazal/db/schema";
import { lockAccount } from "@avazal/mail/event-log";
import type { Attachment } from "@avazal/schema/attachment";
import type {
  DraftId,
  DraftStatus,
  DraftStatusTag,
} from "@avazal/schema/mail-ai";
import { and, eq, inArray } from "drizzle-orm";
import { appendDraftEvent, type DraftRef } from "./draft-events";
import { encodeAttachments, encodeStatus } from "./draft-rows";

type Db = typeof Database.Service;

export interface StatusWrite {
  readonly draft: DraftRef;
  readonly editedBody?: string | null;
  readonly from: readonly DraftStatusTag[];
  readonly messageId?: string;
  readonly now: Date;
  readonly status: DraftStatus;
}

export const writeStatus = (db: Db, write: StatusWrite) =>
  db.transaction(async (tx) => {
    await lockAccount(tx, write.draft.accountId);
    const updated = await tx
      .update(mailDraft)
      .set({
        status: encodeStatus(write.status),
        statusTag: write.status._tag,
        updatedAt: write.now,
        ...(write.editedBody === undefined
          ? {}
          : { editedBody: write.editedBody }),
        ...(write.messageId === undefined
          ? {}
          : { messageId: write.messageId }),
      })
      .where(
        and(
          eq(mailDraft.id, write.draft.id),
          inArray(mailDraft.statusTag, [...write.from])
        )
      )
      .returning({ id: mailDraft.id });
    if (updated.length === 0) {
      return false;
    }
    await appendDraftEvent(tx, write.draft, "draft.changed", write.now);
    return true;
  });

export interface DraftEdit {
  readonly attachments?: readonly Attachment[];
  readonly body: string;
}

export const saveDraftEdit = (
  db: Db,
  id: DraftId,
  edit: DraftEdit,
  now: Date
) =>
  db
    .update(mailDraft)
    .set({
      editedBody: edit.body,
      ...(edit.attachments === undefined
        ? {}
        : { attachments: encodeAttachments(edit.attachments) }),
      regenerationFailedAt: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(mailDraft.id, id),
        inArray(mailDraft.statusTag, ["Ready", "Stale"])
      )
    )
    .returning({ id: mailDraft.id })
    .then((rows) => rows.length > 0);
