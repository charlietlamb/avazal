import type { Database } from "@avazal/db/client";
import { composeDraft } from "@avazal/db/schema";
import type { ComposeDraftId } from "@avazal/schema/mail-ai";
import type { OutboxId } from "@avazal/schema/outbox";
import type { Session } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { ownedDraft } from "./compose-rows";
import { freeToSend } from "./outbox-link";

type Db = typeof Database.Service;

export interface ComposeOutboxRef {
  readonly id: ComposeDraftId;
  readonly outboxId: OutboxId;
}

const linked = (ref: ComposeOutboxRef) =>
  and(eq(composeDraft.id, ref.id), eq(composeDraft.outboxId, ref.outboxId));

export const attachComposeOutbox = (
  db: Db,
  owner: Session,
  ref: ComposeOutboxRef
) =>
  db
    .update(composeDraft)
    .set({ outboxId: ref.outboxId })
    .where(and(ownedDraft(owner, ref.id), freeToSend(composeDraft.outboxId)))
    .returning({ id: composeDraft.id })
    .then((rows) => rows.length > 0);

export const completeComposeSend = (db: Db, ref: ComposeOutboxRef) =>
  db
    .delete(composeDraft)
    .where(linked(ref))
    .then(() => undefined);

export const releaseComposeOutbox = (db: Db, ref: ComposeOutboxRef) =>
  db
    .update(composeDraft)
    .set({ outboxId: null })
    .where(linked(ref))
    .then(() => undefined);
