import { Database } from "@avazal/db/client";
import type { AiSettings, DraftId } from "@avazal/schema/mail-ai";
import { Context, Effect, Layer } from "effect";
import {
  type DraftContext,
  draftContext,
  type ThreadScope,
} from "./draft-context";
import {
  draftById,
  type GeneratedWrite,
  type StatusWrite,
  type StoredDraft,
  saveEditedBody,
  writeGenerated,
  writeStatus,
} from "./draft-rows";
import { readSettings, writeSettings } from "./draft-settings";
import { ownerReplies, type SealedReply } from "./owner-replies";

export interface DraftStoreShape {
  readonly byId: (
    organizationId: string,
    id: DraftId
  ) => Effect.Effect<StoredDraft | undefined>;
  readonly context: (
    scope: ThreadScope
  ) => Effect.Effect<DraftContext | undefined>;
  readonly ownerReplies: (
    accountId: string,
    excludeThreadId: string
  ) => Effect.Effect<readonly SealedReply[]>;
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
      byId: (organizationId, id) =>
        query("byId", () => draftById(db, organizationId, id)).pipe(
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
          Effect.annotateLogs({ draftId: write.id })
        ),
      saveEdit: (id, body, now) =>
        query("saveEdit", () => saveEditedBody(db, id, body, now)).pipe(
          Effect.annotateLogs({ draftId: id })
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
