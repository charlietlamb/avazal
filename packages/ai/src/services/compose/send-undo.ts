import type {
  AlreadySent,
  OutboxNotFound,
} from "@avazal/mail/domain/outbox/outbox";
import { Outbox } from "@avazal/mail/services/outbox/outbox";
import type { RestoredDraft } from "@avazal/schema/mail/api/outbox";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import { ComposeNotFound } from "../../domain/compose/compose-errors";
import { DraftNotFound } from "../../domain/drafts/draft-errors";
import {
  composeSourceId,
  draftSourceId,
} from "../../domain/outbox/outbox-source-id";
import { ComposeStore } from "../../repositories/compose/compose-store";
import { DraftStore } from "../../repositories/drafts/draft-store";
import { makeThreadDraft } from "../drafts/thread-draft";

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
  composeSourceId(sourceId).pipe(Effect.mapError(() => new ComposeNotFound()));

const draftIdOf = (sourceId: string) =>
  draftSourceId(sourceId).pipe(Effect.mapError(() => new DraftNotFound()));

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
      const context = yield* draftStore.context({
        userId: actor.userId,
        threadId: stored.threadId,
      });
      const draft = yield* threadDraft(context, context?.messages ?? []);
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
