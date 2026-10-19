import { makeId } from "@avazal/ids";
import type { MailAccountId } from "@avazal/mail/account";
import { MailProvider, type ProviderError } from "@avazal/mail/mail-provider";
import type { Session } from "@avazal/schema/mail";
import type {
  ComposeCreate,
  ComposeDraft,
  ComposeDraftId,
  ComposeFields,
} from "@avazal/schema/mail-ai";
import { Clock, Context, Duration, Effect, Layer } from "effect";
import {
  ComposeNotFound,
  RecipientsInvalid,
  SenderMailboxMissing,
} from "../domain/compose-errors";
import { checkRecipients, composeMessage } from "../domain/compose-message";
import { ComposeStore } from "../repositories/compose-store";
import { MailSignatures } from "./mail-signatures";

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
  readonly send: (
    session: Session,
    id: ComposeDraftId
  ) => Effect.Effect<
    void,
    ComposeNotFound | RecipientsInvalid | SenderMailboxMissing | ProviderError
  >;
}

export class Compose extends Context.Tag("@avazal/ai/Compose")<
  Compose,
  ComposeShape
>() {}

const SEND_LEASE = Duration.minutes(2);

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
    const provider = yield* MailProvider;
    const signatures = yield* MailSignatures;

    const deliver = (session: Session, draft: ComposeDraft) =>
      Effect.gen(function* () {
        const check = checkRecipients(draft);
        if (check._tag === "Invalid") {
          return yield* new RecipientsInvalid({ invalid: check.invalid });
        }
        const sender = yield* store.senderAccount(session, draft.accountId);
        if (sender === undefined) {
          return yield* new SenderMailboxMissing();
        }
        const accountId = sender as MailAccountId;
        const signature = yield* signatures.signature(accountId);
        yield* provider
          .mailbox(accountId, "realtime")
          .send(composeMessage(draft, signature));
      });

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
      send: (session, id) =>
        Effect.gen(function* () {
          const claimedAt = yield* now;
          const draft = yield* store.claimSend(session, {
            id,
            claimedAt,
            staleBefore: new Date(
              claimedAt.getTime() - Duration.toMillis(SEND_LEASE)
            ),
          });
          if (draft === undefined) {
            return yield* new ComposeNotFound();
          }
          yield* deliver(session, draft).pipe(
            Effect.tapError(() => store.releaseSend(id, claimedAt))
          );
          yield* store.finishSend(id, claimedAt);
        }).pipe(
          Effect.withSpan("Compose.send"),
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
