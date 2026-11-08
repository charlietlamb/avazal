import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { mailDraft } from "@avazal/db/schema";
import { MailDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import { lockAccount } from "@avazal/mail/repositories/sync/events";
import type { DraftRecipients, DraftStatus } from "@avazal/schema/mail/ai";
import type { Attachment } from "@avazal/schema/mail/content/attachment";
import { and, eq, inArray } from "drizzle-orm";
import { Effect } from "effect";
import {
  draftSourcesOf,
  openDraftStates,
} from "../../domain/drafts/draft-moves";
import { sealOne } from "../sealing/seal-one";
import { appendDraftEvent, type DraftRef } from "./draft-events";

type Db = typeof Database.Service;

export interface StatusWrite {
  readonly draft: DraftRef;
  readonly editedBody?: string | null;
  readonly messageId?: string;
  readonly now: Date;
  readonly status: DraftStatus;
}

export const writeStatus = (
  db: Db,
  sealed: SealedTablesShape,
  write: StatusWrite
) =>
  Effect.gen(function* () {
    const cells = yield* sealOne(sealed, MailDrafts, {
      id: write.draft.id,
      accountId: write.draft.accountId,
      status: write.status,
      ...(write.editedBody === undefined
        ? {}
        : { editedBody: write.editedBody }),
    });
    return yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await lockAccount(tx, write.draft.accountId);
        const updated = await tx
          .update(mailDraft)
          .set({
            status: cells.status,
            statusTag: write.status._tag,
            updatedAt: write.now,
            ...("editedBody" in cells ? { editedBody: cells.editedBody } : {}),
            ...(write.messageId === undefined
              ? {}
              : { messageId: write.messageId }),
          })
          .where(
            and(
              eq(mailDraft.id, write.draft.id),
              inArray(mailDraft.statusTag, draftSourcesOf(write.status._tag))
            )
          )
          .returning({ id: mailDraft.id });
        if (updated.length === 0) {
          return false;
        }
        await appendDraftEvent(tx, write.draft, "draft.changed", write.now);
        return true;
      })
    );
  });

export interface DraftEdit {
  readonly attachments?: readonly Attachment[];
  readonly body: string;
  readonly recipients?: DraftRecipients;
}

export const saveDraftEdit = (
  db: Db,
  sealed: SealedTablesShape,
  draft: Pick<DraftRef, "accountId" | "id">,
  edit: DraftEdit,
  now: Date
) =>
  Effect.gen(function* () {
    const cells = yield* sealOne(sealed, MailDrafts, {
      id: draft.id,
      accountId: draft.accountId,
      editedBody: edit.body,
      ...(edit.attachments === undefined
        ? {}
        : { attachments: edit.attachments }),
      ...(edit.recipients === undefined ? {} : { recipients: edit.recipients }),
    });
    const rows = yield* Effect.promise(() =>
      db
        .update(mailDraft)
        .set({
          editedBody: cells.editedBody,
          ...("attachments" in cells ? { attachments: cells.attachments } : {}),
          ...("recipients" in cells ? { recipients: cells.recipients } : {}),
          regenerationFailedAt: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(mailDraft.id, draft.id),
            inArray(mailDraft.statusTag, openDraftStates)
          )
        )
        .returning({ id: mailDraft.id })
    );
    return rows.length > 0;
  });
