import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { AiSettings, DraftId } from "@avazal/schema/mail/ai";
import { Context, Effect, Layer, Runtime } from "effect";
import { type OwnerReply, ownerReplies } from "../facts/owner-replies";
import {
  readSettings,
  type SettingsOwner,
  writeSettings,
} from "../settings/member-settings";
import {
  type DraftCard,
  type DraftContext,
  draftCard,
  draftContext,
  type ThreadScope,
} from "./draft-context";
import {
  attachDraftOutbox,
  completeDraftSend,
  type DraftOutboxAttach,
  type DraftOutboxRef,
  releaseDraftOutbox,
} from "./draft-outbox";
import {
  markTaken,
  type OpenProposal,
  openProposals,
  type TakenWrite,
} from "./draft-proposals";
import {
  type AcceptanceWrite,
  type GeneratedWrite,
  ownedDraft,
  type StoredDraft,
  writeAcceptance,
  writeGenerated,
} from "./draft-rows";
import {
  type DraftEdit,
  type StatusWrite,
  saveDraftEdit,
  writeStatus,
} from "./draft-status-writes";

export interface DraftStoreShape {
  readonly attachOutbox: (attach: DraftOutboxAttach) => Effect.Effect<boolean>;
  readonly card: (scope: ThreadScope) => Effect.Effect<DraftCard | undefined>;
  readonly completeSend: (ref: DraftOutboxRef) => Effect.Effect<void>;
  readonly context: (
    scope: ThreadScope
  ) => Effect.Effect<DraftContext | undefined>;
  readonly markTaken: (write: TakenWrite) => Effect.Effect<boolean>;
  readonly openProposals: (
    accountId: string
  ) => Effect.Effect<readonly OpenProposal[]>;
  readonly owned: (
    userId: string,
    id: DraftId
  ) => Effect.Effect<StoredDraft | undefined>;
  readonly ownerReplies: (
    accountId: string,
    excludeThreadId: string
  ) => Effect.Effect<readonly OwnerReply[]>;
  readonly releaseOutbox: (ref: DraftOutboxRef) => Effect.Effect<void>;
  readonly saveEdit: (
    draft: Pick<StoredDraft, "accountId" | "id">,
    edit: DraftEdit,
    now: Date
  ) => Effect.Effect<boolean>;
  readonly settings: (owner: SettingsOwner) => Effect.Effect<AiSettings>;
  readonly writeAcceptance: (write: AcceptanceWrite) => Effect.Effect<void>;
  readonly writeGenerated: (write: GeneratedWrite) => Effect.Effect<boolean>;
  readonly writeSettings: (
    owner: SettingsOwner,
    settings: AiSettings,
    now: Date
  ) => Effect.Effect<AiSettings>;
  readonly writeStatus: (write: StatusWrite) => Effect.Effect<boolean>;
}

export class DraftStore extends Context.Tag("@avazal/ai/DraftStore")<
  DraftStore,
  DraftStoreShape
>() {}

export const DraftStoreLive = Layer.effect(
  DraftStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    const query = tracedQuery("DraftStore");

    return DraftStore.of({
      card: (scope) =>
        draftCard(db, sealed, scope).pipe(
          Effect.withSpan("DraftStore.card"),
          Effect.annotateLogs({ threadId: scope.threadId })
        ),
      context: (scope) =>
        draftContext(db, sealed, scope).pipe(
          Effect.withSpan("DraftStore.context"),
          Effect.annotateLogs({ threadId: scope.threadId })
        ),
      owned: (userId, id) =>
        ownedDraft(db, sealed, userId, id).pipe(
          Effect.withSpan("DraftStore.owned"),
          Effect.annotateLogs({ draftId: id })
        ),
      openProposals: (accountId) =>
        openProposals(db, sealed, accountId).pipe(
          Effect.withSpan("DraftStore.openProposals"),
          Effect.annotateLogs({ accountId })
        ),
      markTaken: (write) =>
        markTaken(db, sealed, write).pipe(
          Effect.withSpan("DraftStore.markTaken"),
          Effect.annotateLogs({ draftId: write.draft.id })
        ),
      ownerReplies: (accountId, excludeThreadId) =>
        ownerReplies(db, sealed, accountId, excludeThreadId).pipe(
          Effect.withSpan("DraftStore.ownerReplies"),
          Effect.annotateLogs({ accountId })
        ),
      writeAcceptance: (write) =>
        writeAcceptance(db, sealed, write).pipe(
          Effect.withSpan("DraftStore.writeAcceptance"),
          Effect.annotateLogs({ draftId: write.draft.id })
        ),
      writeGenerated: (write) =>
        query("writeGenerated")(() =>
          writeGenerated(db, sealed, run, write)
        ).pipe(
          Effect.annotateLogs({
            accountId: write.accountId,
            threadId: write.threadId,
          })
        ),
      writeStatus: (write) =>
        writeStatus(db, sealed, write).pipe(
          Effect.withSpan("DraftStore.writeStatus"),
          Effect.annotateLogs({ draftId: write.draft.id })
        ),
      saveEdit: (draft, edit, now) =>
        saveDraftEdit(db, sealed, draft, edit, now).pipe(
          Effect.withSpan("DraftStore.saveEdit"),
          Effect.annotateLogs({ draftId: draft.id })
        ),
      attachOutbox: (attach) =>
        attachDraftOutbox(db, sealed, attach).pipe(
          Effect.withSpan("DraftStore.attachOutbox"),
          Effect.annotateLogs({ draftId: attach.id, outboxId: attach.outboxId })
        ),
      completeSend: (ref) =>
        query("completeSend")(() =>
          completeDraftSend(db, sealed, run, ref)
        ).pipe(
          Effect.annotateLogs({ draftId: ref.id, outboxId: ref.outboxId })
        ),
      releaseOutbox: (ref) =>
        query("releaseOutbox")(() => releaseDraftOutbox(db, ref)).pipe(
          Effect.annotateLogs({ draftId: ref.id, outboxId: ref.outboxId })
        ),
      settings: (owner) =>
        readSettings(db, sealed, owner).pipe(
          Effect.withSpan("DraftStore.settings"),
          Effect.annotateLogs({
            organizationId: owner.organizationId,
            userId: owner.userId,
          })
        ),
      writeSettings: (owner, settings, now) =>
        writeSettings(db, sealed, owner, settings, now).pipe(
          Effect.withSpan("DraftStore.writeSettings"),
          Effect.annotateLogs({ userId: owner.userId })
        ),
    });
  })
);
