import { makeBrandedId } from "@avazal/ids";
import { MailProvider, type ProviderError } from "@avazal/mail/mail-provider";
import { newMessageId, senderDomain } from "@avazal/mail/outgoing";
import type { Session } from "@avazal/schema/mail";
import {
  type ComposeCreate,
  type ComposeDraft,
  ComposeDraftId,
  type ComposeFields,
} from "@avazal/schema/mail-ai";
import { Array as Arr, Clock, Context, Duration, Effect, Layer } from "effect";
import {
  ComposeNotFound,
  RecipientsMissing,
  SenderMailboxMissing,
} from "../domain/compose-errors";
import { composeMessage } from "../domain/compose-message";
import { ComposeStore } from "../repositories/compose-store";
import { MailSignatures } from "./mail-signatures";

export interface ComposeShape {
  readonly create: (
    actor: Session,
    request: ComposeCreate
  ) => Effect.Effect<ComposeDraft, SenderMailboxMissing>;
  readonly get: (
    actor: Session,
    id: ComposeDraftId
  ) => Effect.Effect<ComposeDraft, ComposeNotFound>;
  readonly list: (actor: Session) => Effect.Effect<readonly ComposeDraft[]>;
  readonly remove: (
    actor: Session,
    id: ComposeDraftId
  ) => Effect.Effect<void, ComposeNotFound>;
  readonly save: (
    actor: Session,
    id: ComposeDraftId,
    fields: ComposeFields
  ) => Effect.Effect<ComposeDraft, ComposeNotFound>;
  readonly send: (
    actor: Session,
    id: ComposeDraftId
  ) => Effect.Effect<
    void,
    ComposeNotFound | RecipientsMissing | SenderMailboxMissing | ProviderError
  >;
}

export class Compose extends Context.Tag("@avazal/ai/Compose")<
  Compose,
  ComposeShape
>() {}

const SEND_LEASE = Duration.minutes(2);

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));
const newComposeId = makeBrandedId(ComposeDraftId, "mcmp");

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

    const deliver = (actor: Session, draft: ComposeDraft) =>
      Effect.gen(function* () {
        const { to } = draft;
        if (!Arr.isNonEmptyReadonlyArray(to)) {
          return yield* new RecipientsMissing();
        }
        const sender = yield* store.senderMailbox(actor, draft.accountId);
        if (sender === undefined) {
          return yield* new SenderMailboxMissing();
        }
        const email = composeMessage(
          { ...draft, to },
          {
            from: sender.address,
            messageId: yield* newMessageId(senderDomain(sender.address)),
            signature: yield* signatures.signature(sender.id),
          }
        );
        yield* provider
          .mailbox(sender.id, "realtime")
          .send(email)
          .pipe(
            Effect.annotateLogs({
              accountId: sender.id,
              messageId: email.messageId,
            })
          );
      });

    return Compose.of({
      list: (actor) =>
        store
          .list(actor)
          .pipe(
            Effect.withSpan("Compose.list"),
            Effect.annotateLogs({ organizationId: actor.organizationId })
          ),
      create: (actor, { accountId, ...fields }) =>
        Effect.gen(function* () {
          const sender = yield* store.senderMailbox(actor, accountId);
          if (sender === undefined) {
            return yield* new SenderMailboxMissing();
          }
          return yield* store.insert(actor, {
            id: yield* newComposeId,
            accountId: sender.id,
            fields,
            now: yield* now,
          });
        }).pipe(
          Effect.withSpan("Compose.create"),
          Effect.annotateLogs({ organizationId: actor.organizationId })
        ),
      get: (actor, id) =>
        Effect.flatMap(store.find(actor, id), found).pipe(
          Effect.withSpan("Compose.get"),
          Effect.annotateLogs({
            organizationId: actor.organizationId,
            composeId: id,
          })
        ),
      save: (actor, id, fields) =>
        Effect.gen(function* () {
          return yield* found(yield* store.save(actor, id, fields, yield* now));
        }).pipe(
          Effect.withSpan("Compose.save"),
          Effect.annotateLogs({
            organizationId: actor.organizationId,
            composeId: id,
          })
        ),
      send: (actor, id) =>
        Effect.gen(function* () {
          const claimedAt = yield* now;
          const draft = yield* store.claimSend(actor, {
            id,
            claimedAt,
            staleBefore: new Date(
              claimedAt.getTime() - Duration.toMillis(SEND_LEASE)
            ),
          });
          if (draft === undefined) {
            return yield* new ComposeNotFound();
          }
          yield* deliver(actor, draft).pipe(
            Effect.tapError(() => store.releaseSend(id, claimedAt))
          );
          yield* store.finishSend(id, claimedAt);
        }).pipe(
          Effect.withSpan("Compose.send"),
          Effect.annotateLogs({
            organizationId: actor.organizationId,
            composeId: id,
          })
        ),
      remove: (actor, id) =>
        Effect.gen(function* () {
          if (!(yield* store.remove(actor, id))) {
            return yield* new ComposeNotFound();
          }
        }).pipe(
          Effect.withSpan("Compose.remove"),
          Effect.annotateLogs({
            organizationId: actor.organizationId,
            composeId: id,
          })
        ),
    });
  })
);
