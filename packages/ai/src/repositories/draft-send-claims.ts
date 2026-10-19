import type { Database } from "@avazal/db/client";
import { mailDraft } from "@avazal/db/schema";
import { lockAccount } from "@avazal/mail/event-log";
import type { DraftId, DraftStatus } from "@avazal/schema/mail-ai";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { appendDraftEvent, type DraftRef } from "./draft-events";
import { encodeStatus } from "./draft-rows";

type Db = typeof Database.Service;

export interface SendClaim {
  readonly claimedAt: Date;
  readonly id: DraftId;
  readonly messageId: string;
  readonly staleBefore: Date;
}

export const claimSend = (db: Db, claim: SendClaim) =>
  db
    .update(mailDraft)
    .set({ sendClaimedAt: claim.claimedAt })
    .where(
      and(
        eq(mailDraft.id, claim.id),
        eq(mailDraft.statusTag, "Ready"),
        eq(mailDraft.messageId, claim.messageId),
        or(
          isNull(mailDraft.sendClaimedAt),
          lt(mailDraft.sendClaimedAt, claim.staleBefore)
        )
      )
    )
    .returning({ id: mailDraft.id })
    .then((rows) => rows.length > 0);

const heldBy = (id: DraftId, claimedAt: Date) =>
  and(eq(mailDraft.id, id), eq(mailDraft.sendClaimedAt, claimedAt));

export const releaseSend = (db: Db, id: DraftId, claimedAt: Date) =>
  db
    .update(mailDraft)
    .set({ sendClaimedAt: null })
    .where(heldBy(id, claimedAt))
    .then(() => undefined);

export interface FinishedSend {
  readonly claimedAt: Date;
  readonly draft: DraftRef;
  readonly now: Date;
  readonly status: Extract<DraftStatus, { readonly _tag: "Sent" }>;
}

export const finishSend = (db: Db, finished: FinishedSend) =>
  db.transaction(async (tx) => {
    await lockAccount(tx, finished.draft.accountId);
    const updated = await tx
      .update(mailDraft)
      .set({
        status: encodeStatus(finished.status),
        statusTag: finished.status._tag,
        sendClaimedAt: null,
        updatedAt: finished.now,
      })
      .where(heldBy(finished.draft.id, finished.claimedAt))
      .returning({ id: mailDraft.id });
    if (updated.length > 0) {
      await appendDraftEvent(tx, finished.draft, "draft.changed", finished.now);
    }
  });
