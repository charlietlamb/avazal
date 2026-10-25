import { Outbox } from "@avazal/mail/outbox";
import type { AlreadySent, OutboxNotFound } from "@avazal/mail/outbox-domain";
import { ComposeDraftId, DraftId } from "@avazal/schema/mail-ai";
import type { OutboxId } from "@avazal/schema/outbox";
import type { RestoredDraft } from "@avazal/schema/outbox-api";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Schema } from "effect";
import { ComposeNotFound } from "../domain/compose-errors";
import { DraftNotFound } from "../domain/draft-errors";
import { ComposeStore } from "../repositories/compose-store";
import { DraftStore } from "../repositories/draft-store";
import { makeThreadDraft } from "./thread-draft";

export type UndoError =
  | OutboxNotFound
  | AlreadySent
  | ComposeNotFound
  | DraftNotFound;

export interface SendUndoShape {
  readonly cancel: (
    actor: Session,
    id: OutboxId
  ) => Effect.Effect<RestoredDraft, UndoError>;
}

export class SendUndo extends Context.Tag("@avazal/ai/SendUndo")<
  SendUndo,
  SendUndoShape
>() {}

const composeIdOf = (sourceId: string) =>
  Schema.decodeUnknown(ComposeDraftId)(sourceId).pipe(
    Effect.mapError(() => new ComposeNotFound())
  );

const draftIdOf = (sourceId: string) =>
  Schema.decodeUnknown(DraftId)(sourceId).pipe(
    Effect.mapError(() => new DraftNotFound())
  );

const make = Effect.gen(function* () {
  const outbox = yield* Outbox;
  const composeStore = yield* ComposeStore;
  const draftStore = yield* DraftStore;
  const threadDraft = yield* makeThreadDraft;

  const restoreCompose = (actor: Session, sourceId: string) =>
    Effect.gen(function* () {
      const draft = yield* composeStore.find(
        actor,
        yield* composeIdOf(sourceId)
      );
      if (draft === undefined) {
        return yield* new ComposeNotFound();
      }
      return { source: "compose", draft } satisfies RestoredDraft;
    });

  const restoreReply = (actor: Session, sourceId: string) =>
    Effect.gen(function* () {
      const stored = yield* draftStore.owned(
        actor.userId,
        yield* draftIdOf(sourceId)
      );
      if (stored === undefined) {
        return yield* new DraftNotFound();
      }
      const draft = yield* threadDraft(
        yield* draftStore.context({
          userId: actor.userId,
          threadId: stored.threadId,
        })
      );
      if (draft === null) {
        return yield* new DraftNotFound();
      }
      return {
        source: "draft",
        threadId: stored.threadId,
        draft,
      } satisfies RestoredDraft;
    });

  const cancel = Effect.fn("SendUndo.cancel")(
    function* (actor: Session, id: OutboxId) {
      const entry = yield* outbox.cancel(actor, id);
      const restored: RestoredDraft =
        entry.source === "compose"
          ? yield* restoreCompose(actor, entry.sourceId)
          : yield* restoreReply(actor, entry.sourceId);
      yield* Effect.logInfo("send undone");
      return restored;
    },
    (effect, actor, id) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        outboxId: id,
      })
  );

  return SendUndo.of({ cancel });
});

export const SendUndoLive = Layer.effect(SendUndo, make);
