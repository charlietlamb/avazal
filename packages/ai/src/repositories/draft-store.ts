import { mailScope } from "@avazal/crypto/scope";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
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
import { readSettings, writeSettings } from "./draft-settings";
import {
  type DraftEdit,
  type StatusWrite,
  saveDraftEdit,
  writeStatus,
} from "./draft-status-writes";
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
    id: DraftId,
    edit: DraftEdit,
    now: Date
  ) => Effect.Effect<boolean>;
  readonly settings: (userId: string) => Effect.Effect<AiSettings>;
  readonly writeAcceptance: (
    write: Parameters<typeof writeAcceptance>[1]
  ) => Effect.Effect<void>;
  readonly writeGenerated: (write: GeneratedWrite) => Effect.Effect<boolean>;
  readonly writeSettings: (
    userId: string,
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
    const keyring = yield* scopedKeyring(mailScope);
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`DraftStore.${name}`));

    return DraftStore.of({
      context: (scope) =>
        draftContext(db, keyring, scope).pipe(
          Effect.withSpan("DraftStore.context"),
          Effect.annotateLogs({ threadId: scope.threadId })
        ),
      owned: (userId, id) =>
        query("owned", () => ownedDraft(db, userId, id)).pipe(
          Effect.annotateLogs({ draftId: id })
        ),
      openProposals: (accountId) =>
        query("openProposals", () => openProposals(db, accountId)).pipe(
          Effect.annotateLogs({ accountId })
        ),
      markTaken: (write) =>
        query("markTaken", () => markTaken(db, write)).pipe(
          Effect.annotateLogs({ draftId: write.draft.id })
        ),
      ownerReplies: (accountId, excludeThreadId) =>
        Effect.flatMap(keyring.one(accountId), (keys) =>
          query("ownerReplies", () =>
            ownerReplies(db, keys, accountId, excludeThreadId)
          )
        ).pipe(Effect.annotateLogs({ accountId })),
      writeAcceptance: (write) =>
        query("writeAcceptance", () => writeAcceptance(db, write)).pipe(
          Effect.annotateLogs({ draftId: write.draft.id })
        ),
      writeGenerated: (write) =>
        query("writeGenerated", () => writeGenerated(db, write)).pipe(
          Effect.annotateLogs({
            accountId: write.accountId,
            threadId: write.threadId,
          })
        ),
      writeStatus: (write) =>
        query("writeStatus", () => writeStatus(db, write)).pipe(
          Effect.annotateLogs({ draftId: write.draft.id })
        ),
      saveEdit: (id, edit, now) =>
        query("saveEdit", () => saveDraftEdit(db, id, edit, now)).pipe(
          Effect.annotateLogs({ draftId: id })
        ),
      attachOutbox: (attach) =>
        query("attachOutbox", () => attachDraftOutbox(db, attach)).pipe(
          Effect.annotateLogs({ draftId: attach.id, outboxId: attach.outboxId })
        ),
      completeSend: (ref) =>
        query("completeSend", () => completeDraftSend(db, ref)).pipe(
          Effect.annotateLogs({ draftId: ref.id, outboxId: ref.outboxId })
        ),
      releaseOutbox: (ref) =>
        query("releaseOutbox", () => releaseDraftOutbox(db, ref)).pipe(
          Effect.annotateLogs({ draftId: ref.id, outboxId: ref.outboxId })
        ),
      settings: (userId) =>
        query("settings", () => readSettings(db, userId)).pipe(
          Effect.annotateLogs({ userId })
        ),
      writeSettings: (userId, settings, now) =>
        query("writeSettings", () =>
          writeSettings(db, userId, settings, now)
        ).pipe(Effect.annotateLogs({ userId })),
    });
  })
);
