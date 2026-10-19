import { makeId } from "@avazal/ids";
import type { Session } from "@avazal/schema/mail";
import type {
  ComposeCreate,
  ComposeDraft,
  ComposeDraftId,
  ComposeFields,
} from "@avazal/schema/mail-ai";
import { Clock, Context, Effect, Layer } from "effect";
import {
  ComposeNotFound,
  SenderMailboxMissing,
} from "../domain/compose-errors";
import { ComposeStore } from "../repositories/compose-store";

export interface ComposeShape {
  readonly create: (
    session: Session,
    request: ComposeCreate
  ) => Effect.Effect<ComposeDraft, SenderMailboxMissing>;
  readonly get: (
    session: Session,
    id: ComposeDraftId
  ) => Effect.Effect<ComposeDraft, ComposeNotFound>;
  readonly list: (session: Session) => Effect.Effect<readonly ComposeDraft[]>;
  readonly remove: (
    session: Session,
    id: ComposeDraftId
  ) => Effect.Effect<void, ComposeNotFound>;
  readonly save: (
    session: Session,
    id: ComposeDraftId,
    fields: ComposeFields
  ) => Effect.Effect<ComposeDraft, ComposeNotFound>;
}

export class Compose extends Context.Tag("@avazal/ai/Compose")<
  Compose,
  ComposeShape
>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));
const newComposeId = Effect.map(makeId("mcmp"), (id) => id as ComposeDraftId);

const found = <A>(value: A | undefined) =>
  value === undefined
    ? Effect.fail(new ComposeNotFound())
    : Effect.succeed(value);

export const ComposeLive = Layer.effect(
  Compose,
  Effect.gen(function* () {
    const store = yield* ComposeStore;

    return Compose.of({
      list: (session) =>
        store
          .list(session)
          .pipe(
            Effect.withSpan("Compose.list"),
            Effect.annotateLogs({ userId: session.userId })
          ),
      create: (session, { accountId, ...fields }) =>
        Effect.gen(function* () {
          const sender = yield* store.senderAccount(session, accountId);
          if (sender === undefined) {
            return yield* new SenderMailboxMissing();
          }
          return yield* store.insert(session, {
            id: yield* newComposeId,
            accountId: sender,
            fields,
            now: yield* now,
          });
        }).pipe(
          Effect.withSpan("Compose.create"),
          Effect.annotateLogs({ userId: session.userId })
        ),
      get: (session, id) =>
        Effect.flatMap(store.find(session, id), found).pipe(
          Effect.withSpan("Compose.get"),
          Effect.annotateLogs({ composeId: id })
        ),
      save: (session, id, fields) =>
        Effect.gen(function* () {
          return yield* found(
            yield* store.save(session, id, fields, yield* now)
          );
        }).pipe(
          Effect.withSpan("Compose.save"),
          Effect.annotateLogs({ composeId: id })
        ),
      remove: (session, id) =>
        Effect.gen(function* () {
          if (!(yield* store.remove(session, id))) {
            return yield* new ComposeNotFound();
          }
        }).pipe(
          Effect.withSpan("Compose.remove"),
          Effect.annotateLogs({ composeId: id })
        ),
    });
  })
);
