import type { Database } from "@avazal/db/client";
import { mailComposeDraft } from "@avazal/db/schema";
import type { ComposeDraftId } from "@avazal/schema/mail/ai";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import type { Session } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { freeToSend } from "../outbox/outbox-link";
import { ownedCompose } from "./compose-rows";

type Db = typeof Database.Service;

export interface ComposeOutboxRef {
  readonly id: ComposeDraftId;
  readonly outboxId: OutboxId;
}

const linked = (ref: ComposeOutboxRef) =>
  and(
    eq(mailComposeDraft.id, ref.id),
    eq(mailComposeDraft.outboxId, ref.outboxId)
  );

export const attachComposeOutbox = (
  db: Db,
  owner: Session,
  ref: ComposeOutboxRef
) =>
  db
    .update(mailComposeDraft)
    .set({ outboxId: ref.outboxId })
    .where(
      and(ownedCompose(owner, ref.id), freeToSend(mailComposeDraft.outboxId))
    )
    .returning({ id: mailComposeDraft.id })
    .then((rows) => rows.length > 0);

export const completeComposeSend = (db: Db, ref: ComposeOutboxRef) =>
  db
    .delete(mailComposeDraft)
    .where(linked(ref))
    .then(() => undefined);

export const releaseComposeOutbox = (db: Db, ref: ComposeOutboxRef) =>
  db
    .update(mailComposeDraft)
    .set({ outboxId: null })
    .where(linked(ref))
    .then(() => undefined);
