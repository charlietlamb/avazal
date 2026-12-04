import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type {
  ComposeDraft,
  ComposeDraftId,
  ComposeFields,
} from "@avazal/schema/mail/ai";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import {
  attachComposeOutbox,
  type ComposeOutboxRef,
  completeComposeSend,
  releaseComposeOutbox,
} from "./compose-outbox";
import {
  countComposeDrafts,
  findComposeDraft,
  insertComposeDraft,
  listComposeDrafts,
  type NewComposeDraft,
  removeComposeDraft,
  type SenderMailbox,
  saveComposeDraft,
  senderMailbox,
  toSender,
} from "./compose-rows";

export interface ComposeStoreShape {
  readonly attachOutbox: (
    owner: Session,
    ref: ComposeOutboxRef
  ) => Effect.Effect<boolean>;
  readonly completeSend: (ref: ComposeOutboxRef) => Effect.Effect<void>;
  readonly count: (owner: Session) => Effect.Effect<number>;
  readonly find: (
    owner: Session,
    id: ComposeDraftId
  ) => Effect.Effect<ComposeDraft | undefined>;
  readonly insert: (
    owner: Session,
    draft: NewComposeDraft
  ) => Effect.Effect<ComposeDraft>;
  readonly list: (owner: Session) => Effect.Effect<readonly ComposeDraft[]>;
  readonly releaseOutbox: (ref: ComposeOutboxRef) => Effect.Effect<void>;
  readonly remove: (
    owner: Session,
    id: ComposeDraftId
  ) => Effect.Effect<boolean>;
  readonly save: (
    owner: Session,
    id: ComposeDraftId,
    fields: ComposeFields,
    now: Date
  ) => Effect.Effect<ComposeDraft | undefined>;
  readonly senderMailbox: (
    owner: Session,
    accountId: string | undefined
  ) => Effect.Effect<SenderMailbox | undefined>;
}

export class ComposeStore extends Context.Tag("@avazal/ai/ComposeStore")<
  ComposeStore,
  ComposeStoreShape
>() {}

export const ComposeStoreLive = Layer.effect(
  ComposeStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const query = tracedQuery("ComposeStore");

    return ComposeStore.of({
      list: (owner) =>
        listComposeDrafts(db, sealed, owner).pipe(
          Effect.withSpan("ComposeStore.list"),
          Effect.annotateLogs({ userId: owner.userId })
        ),
      count: (owner) =>
        query("count")(() => countComposeDrafts(db, owner)).pipe(
          Effect.map(([row]) => row?.total ?? 0),
          Effect.annotateLogs({ userId: owner.userId })
        ),
      find: (owner, id) =>
        findComposeDraft(db, sealed, owner, id).pipe(
          Effect.withSpan("ComposeStore.find"),
          Effect.annotateLogs({ composeId: id })
        ),
      senderMailbox: (owner, accountId) =>
        query("senderMailbox")(() => senderMailbox(db, owner, accountId)).pipe(
          Effect.map(([row]) => row && toSender(row)),
          Effect.annotateLogs({ userId: owner.userId, accountId })
        ),
      insert: (owner, draft) =>
        insertComposeDraft(db, sealed, owner, draft).pipe(
          Effect.withSpan("ComposeStore.insert"),
          Effect.annotateLogs({ composeId: draft.id })
        ),
      save: (owner, id, fields, now) =>
        saveComposeDraft(db, sealed, owner, id, fields, now).pipe(
          Effect.withSpan("ComposeStore.save"),
          Effect.annotateLogs({ composeId: id })
        ),
      attachOutbox: (owner, ref) =>
        query("attachOutbox")(() => attachComposeOutbox(db, owner, ref)).pipe(
          Effect.map((rows) => rows.length > 0),
          Effect.annotateLogs({ composeId: ref.id, outboxId: ref.outboxId })
        ),
      completeSend: (ref) =>
        query("completeSend")(() => completeComposeSend(db, ref)).pipe(
          Effect.asVoid,
          Effect.annotateLogs({ composeId: ref.id, outboxId: ref.outboxId })
        ),
      releaseOutbox: (ref) =>
        query("releaseOutbox")(() => releaseComposeOutbox(db, ref)).pipe(
          Effect.asVoid,
          Effect.annotateLogs({ composeId: ref.id, outboxId: ref.outboxId })
        ),
      remove: (owner, id) =>
        query("remove")(() => removeComposeDraft(db, owner, id)).pipe(
          Effect.map((rows) => rows.length > 0),
          Effect.annotateLogs({ composeId: id })
        ),
    });
  })
);
