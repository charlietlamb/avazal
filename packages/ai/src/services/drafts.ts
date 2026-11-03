import { Holds } from "@avazal/scheduling/holds";
import type {
  AiSettings,
  DraftEditRequest,
  DraftId,
} from "@avazal/schema/mail-ai";
import type { Session } from "@avazal/schema/principal";
import { Context, DateTime, Effect, Layer } from "effect";
import { DraftNotFound } from "../domain/draft-errors";
import { DraftStore } from "../repositories/draft-store";

export interface DraftsShape {
  readonly discard: (
    session: Session,
    id: DraftId
  ) => Effect.Effect<void, DraftNotFound>;
  readonly edit: (
    session: Session,
    id: DraftId,
    edit: DraftEditRequest
  ) => Effect.Effect<void, DraftNotFound>;
  readonly keep: (
    session: Session,
    id: DraftId
  ) => Effect.Effect<void, DraftNotFound>;
  readonly settings: (session: Session) => Effect.Effect<AiSettings>;
  readonly updateSettings: (
    session: Session,
    settings: AiSettings
  ) => Effect.Effect<AiSettings>;
}

export class Drafts extends Context.Tag("@avazal/ai/Drafts")<
  Drafts,
  DraftsShape
>() {}

export const DraftsLive = Layer.effect(
  Drafts,
  Effect.gen(function* () {
    const store = yield* DraftStore;
    const holds = yield* Holds;

    const owned = (session: Session, id: DraftId) =>
      Effect.flatMap(store.owned(session.userId, id), (draft) =>
        draft === undefined
          ? Effect.fail(new DraftNotFound())
          : Effect.succeed(draft)
      );

    const ensure = (written: boolean) =>
      written ? Effect.void : Effect.fail(new DraftNotFound());

    return Drafts.of({
      edit: (session, id, edit) =>
        Effect.gen(function* () {
          const draft = yield* owned(session, id);
          yield* ensure(
            yield* store.saveEdit(draft, edit, yield* DateTime.nowAsDate)
          );
        }).pipe(
          Effect.withSpan("Drafts.edit"),
          Effect.annotateLogs({ draftId: id })
        ),
      discard: (session, id) =>
        Effect.gen(function* () {
          const draft = yield* owned(session, id);
          yield* ensure(
            yield* store.writeStatus({
              draft,
              from: ["Ready", "Stale", "Failed"],
              status: { _tag: "Discarded" },
              now: yield* DateTime.nowAsDate,
            })
          );
          yield* holds.releaseDraft(id);
        }).pipe(
          Effect.withSpan("Drafts.discard"),
          Effect.annotateLogs({ draftId: id })
        ),
      keep: (session, id) =>
        Effect.gen(function* () {
          const draft = yield* owned(session, id);
          if (draft.status._tag !== "Stale") {
            return yield* new DraftNotFound();
          }
          yield* ensure(
            yield* store.writeStatus({
              draft,
              from: ["Stale"],
              status: { _tag: "Ready", draft: draft.status.draft },
              messageId: draft.status.before.messageId,
              now: yield* DateTime.nowAsDate,
            })
          );
        }).pipe(
          Effect.withSpan("Drafts.keep"),
          Effect.annotateLogs({ draftId: id })
        ),
      settings: (session) =>
        store
          .settings(session)
          .pipe(
            Effect.withSpan("Drafts.settings"),
            Effect.annotateLogs({ userId: session.userId })
          ),
      updateSettings: (session, settings) =>
        Effect.gen(function* () {
          return yield* store.writeSettings(
            { organizationId: session.organizationId, userId: session.userId },
            settings,
            yield* DateTime.nowAsDate
          );
        }).pipe(
          Effect.withSpan("Drafts.updateSettings"),
          Effect.annotateLogs({ userId: session.userId })
        ),
    });
  })
);
