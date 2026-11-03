import { SealedTables } from "@avazal/crypto/sealed-tables";
import { sealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { Database } from "@avazal/db/client";
import type { AiSettings, DraftId } from "@avazal/schema/mail-ai";
import { Context, Effect, Layer } from "effect";
import {
  type DraftContext,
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
import {
  readSettings,
  type SettingsOwner,
  writeSettings,
} from "./member-settings";
import { type OwnerReply, ownerReplies } from "./owner-replies";

export interface DraftStoreShape {
  readonly attachOutbox: (attach: DraftOutboxAttach) => Effect.Effect<boolean>;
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
  readonly writeAcceptance: (
    write: Parameters<typeof writeAcceptance>[2]
  ) => Effect.Effect<void>;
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
    const sealedAsync = yield* sealedTablesAsync;
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`DraftStore.${name}`));

    return DraftStore.of({
      context: (scope) =>
        draftContext(db, sealed, sealedAsync, scope).pipe(
          Effect.withSpan("DraftStore.context"),
          Effect.annotateLogs({ threadId: scope.threadId })
        ),
      owned: (userId, id) =>
        query("owned", () => ownedDraft(db, sealedAsync, userId, id)).pipe(
          Effect.annotateLogs({ draftId: id })
        ),
      openProposals: (accountId) =>
        query("openProposals", () =>
          openProposals(db, sealedAsync, accountId)
        ).pipe(Effect.annotateLogs({ accountId })),
      markTaken: (write) =>
        query("markTaken", () => markTaken(db, sealedAsync, write)).pipe(
          Effect.annotateLogs({ draftId: write.draft.id })
        ),
      ownerReplies: (accountId, excludeThreadId) =>
        ownerReplies(db, sealed, accountId, excludeThreadId).pipe(
          Effect.withSpan("DraftStore.ownerReplies"),
          Effect.annotateLogs({ accountId })
        ),
      writeAcceptance: (write) =>
        query("writeAcceptance", () =>
          writeAcceptance(db, sealedAsync, write)
        ).pipe(Effect.annotateLogs({ draftId: write.draft.id })),
      writeGenerated: (write) =>
        query("writeGenerated", () =>
          writeGenerated(db, sealedAsync, write)
        ).pipe(
          Effect.annotateLogs({
            accountId: write.accountId,
            threadId: write.threadId,
          })
        ),
      writeStatus: (write) =>
        query("writeStatus", () => writeStatus(db, sealedAsync, write)).pipe(
          Effect.annotateLogs({ draftId: write.draft.id })
        ),
      saveEdit: (draft, edit, now) =>
        query("saveEdit", () =>
          saveDraftEdit(db, sealedAsync, draft, edit, now)
        ).pipe(Effect.annotateLogs({ draftId: draft.id })),
      attachOutbox: (attach) =>
        query("attachOutbox", () =>
          attachDraftOutbox(db, sealedAsync, attach)
        ).pipe(
          Effect.annotateLogs({ draftId: attach.id, outboxId: attach.outboxId })
        ),
      completeSend: (ref) =>
        query("completeSend", () =>
          completeDraftSend(db, sealedAsync, ref)
        ).pipe(
          Effect.annotateLogs({ draftId: ref.id, outboxId: ref.outboxId })
        ),
      releaseOutbox: (ref) =>
        query("releaseOutbox", () => releaseDraftOutbox(db, ref)).pipe(
          Effect.annotateLogs({ draftId: ref.id, outboxId: ref.outboxId })
        ),
      settings: (owner) =>
        query("settings", () => readSettings(db, sealedAsync, owner)).pipe(
          Effect.annotateLogs({
            organizationId: owner.organizationId,
            userId: owner.userId,
          })
        ),
      writeSettings: (owner, settings, now) =>
        query("writeSettings", () =>
          writeSettings(db, sealedAsync, owner, settings, now)
        ).pipe(Effect.annotateLogs({ userId: owner.userId })),
    });
  })
);
