import type { Database } from "@avazal/db/client";
import { composeDraft } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/mail";
import type { ComposeDraftId } from "@avazal/schema/mail-ai";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { draftColumns, firstDraft, ownedDraft } from "./compose-rows";

type Db = typeof Database.Service;

export interface ComposeSendClaim {
  readonly claimedAt: Date;
  readonly id: ComposeDraftId;
  readonly staleBefore: Date;
}

export const claimComposeSend = (
  db: Db,
  owner: Session,
  claim: ComposeSendClaim
) =>
  db
    .update(composeDraft)
    .set({ sendClaimedAt: claim.claimedAt })
    .where(
      and(
        ownedDraft(owner, claim.id),
        or(
          isNull(composeDraft.sendClaimedAt),
          lt(composeDraft.sendClaimedAt, claim.staleBefore)
        )
      )
    )
    .returning(draftColumns)
    .then(firstDraft);

const heldBy = (id: ComposeDraftId, claimedAt: Date) =>
  and(eq(composeDraft.id, id), eq(composeDraft.sendClaimedAt, claimedAt));

export const releaseComposeSend = (
  db: Db,
  id: ComposeDraftId,
  claimedAt: Date
) =>
  db
    .update(composeDraft)
    .set({ sendClaimedAt: null })
    .where(heldBy(id, claimedAt))
    .then(() => undefined);

export const finishComposeSend = (
  db: Db,
  id: ComposeDraftId,
  claimedAt: Date
) =>
  db
    .delete(composeDraft)
    .where(heldBy(id, claimedAt))
    .then(() => undefined);
