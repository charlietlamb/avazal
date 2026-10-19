import { Database } from "@avazal/db/client";
import type { Session } from "@avazal/schema/mail";
import type {
  ComposeDraft,
  ComposeDraftId,
  ComposeFields,
} from "@avazal/schema/mail-ai";
import { Context, Effect, Layer } from "effect";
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
} from "./compose-rows";
import {
  type ComposeSendClaim,
  claimComposeSend,
  finishComposeSend,
  releaseComposeSend,
} from "./compose-send-claims";

export interface ComposeStoreShape {
  readonly claimSend: (
    owner: Session,
    claim: ComposeSendClaim
  ) => Effect.Effect<ComposeDraft | undefined>;
  readonly count: (owner: Session) => Effect.Effect<number>;
  readonly find: (
    owner: Session,
    id: ComposeDraftId
  ) => Effect.Effect<ComposeDraft | undefined>;
  readonly finishSend: (
    id: ComposeDraftId,
    claimedAt: Date
  ) => Effect.Effect<void>;
  readonly insert: (
    owner: Session,
    draft: NewComposeDraft
  ) => Effect.Effect<ComposeDraft>;
  readonly list: (owner: Session) => Effect.Effect<readonly ComposeDraft[]>;
  readonly releaseSend: (
    id: ComposeDraftId,
    claimedAt: Date
  ) => Effect.Effect<void>;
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
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`ComposeStore.${name}`));

    return ComposeStore.of({
      list: (owner) =>
        query("list", () => listComposeDrafts(db, owner)).pipe(
          Effect.annotateLogs({ userId: owner.userId })
        ),
      count: (owner) =>
        query("count", () => countComposeDrafts(db, owner)).pipe(
          Effect.annotateLogs({ userId: owner.userId })
        ),
      find: (owner, id) =>
        query("find", () => findComposeDraft(db, owner, id)).pipe(
          Effect.annotateLogs({ composeId: id })
        ),
      senderMailbox: (owner, accountId) =>
        query("senderMailbox", () => senderMailbox(db, owner, accountId)).pipe(
          Effect.annotateLogs({ userId: owner.userId, accountId })
        ),
      insert: (owner, draft) =>
        query("insert", () => insertComposeDraft(db, owner, draft)).pipe(
          Effect.annotateLogs({ composeId: draft.id })
        ),
      save: (owner, id, fields, now) =>
        query("save", () => saveComposeDraft(db, owner, id, fields, now)).pipe(
          Effect.annotateLogs({ composeId: id })
        ),
      claimSend: (owner, claim) =>
        query("claimSend", () => claimComposeSend(db, owner, claim)).pipe(
          Effect.annotateLogs({ composeId: claim.id })
        ),
      releaseSend: (id, claimedAt) =>
        query("releaseSend", () => releaseComposeSend(db, id, claimedAt)).pipe(
          Effect.annotateLogs({ composeId: id })
        ),
      finishSend: (id, claimedAt) =>
        query("finishSend", () => finishComposeSend(db, id, claimedAt)).pipe(
          Effect.annotateLogs({ composeId: id })
        ),
      remove: (owner, id) =>
        query("remove", () => removeComposeDraft(db, owner, id)).pipe(
          Effect.annotateLogs({ composeId: id })
        ),
    });
  })
);
