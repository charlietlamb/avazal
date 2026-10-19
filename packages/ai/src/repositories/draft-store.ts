import { Database } from "@avazal/db/client";
import type { AiSettings, DraftId } from "@avazal/schema/mail-ai";
import { Context, Effect, Layer } from "effect";
import {
  type DraftContext,
  draftContext,
  type ThreadScope,
} from "./draft-context";
import {
  type GeneratedWrite,
  ownedDraft,
  type StoredDraft,
  writeGenerated,
} from "./draft-rows";
import {
  claimSend,
  type FinishedSend,
  finishSend,
  releaseSend,
  type SendClaim,
} from "./draft-send-claims";
import { readSettings, writeSettings } from "./draft-settings";
import {
  type StatusWrite,
  saveEditedBody,
  writeStatus,
} from "./draft-status-writes";
import { ownerReplies, type SealedReply } from "./owner-replies";

export interface DraftStoreShape {
  readonly claimSend: (claim: SendClaim) => Effect.Effect<boolean>;
  readonly context: (
    scope: ThreadScope
  ) => Effect.Effect<DraftContext | undefined>;
  readonly finishSend: (finished: FinishedSend) => Effect.Effect<void>;
  readonly owned: (
    userId: string,
    id: DraftId
  ) => Effect.Effect<StoredDraft | undefined>;
  readonly ownerReplies: (
    accountId: string,
    excludeThreadId: string
  ) => Effect.Effect<readonly SealedReply[]>;
  readonly releaseSend: (id: DraftId, claimedAt: Date) => Effect.Effect<void>;
  readonly saveEdit: (
    id: DraftId,
    body: string,
    now: Date
  ) => Effect.Effect<boolean>;
  readonly settings: (userId: string) => Effect.Effect<AiSettings>;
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
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`DraftStore.${name}`));

    return DraftStore.of({
      context: (scope) =>
        query("context", () => draftContext(db, scope)).pipe(
          Effect.annotateLogs({ threadId: scope.threadId })
        ),
      owned: (userId, id) =>
        query("owned", () => ownedDraft(db, userId, id)).pipe(
          Effect.annotateLogs({ draftId: id })
        ),
      ownerReplies: (accountId, excludeThreadId) =>
        query("ownerReplies", () =>
          ownerReplies(db, accountId, excludeThreadId)
        ).pipe(Effect.annotateLogs({ accountId })),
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
      saveEdit: (id, body, now) =>
        query("saveEdit", () => saveEditedBody(db, id, body, now)).pipe(
          Effect.annotateLogs({ draftId: id })
        ),
      claimSend: (claim) =>
        query("claimSend", () => claimSend(db, claim)).pipe(
          Effect.annotateLogs({ draftId: claim.id })
        ),
      releaseSend: (id, claimedAt) =>
        query("releaseSend", () => releaseSend(db, id, claimedAt)).pipe(
          Effect.annotateLogs({ draftId: id })
        ),
      finishSend: (finished) =>
        query("finishSend", () => finishSend(db, finished)).pipe(
          Effect.annotateLogs({ draftId: finished.draft.id })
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
