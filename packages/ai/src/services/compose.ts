import { makeBrandedId } from "@avazal/ids";
import type { ProviderError } from "@avazal/mail/mail-provider";
import { Outbox } from "@avazal/mail/outbox";
import type {
  InvalidSendTime,
  MailboxNeedsReconnect,
} from "@avazal/mail/outbox-domain";
import { newMessageId, senderDomain } from "@avazal/mail/outgoing";
import type { Session } from "@avazal/schema/mail";
import {
  type ComposeCreate,
  type ComposeDraft,
  ComposeDraftId,
  type ComposeFields,
} from "@avazal/schema/mail-ai";
import type { SendAccepted, SendOptions } from "@avazal/schema/outbox";
import { Array as Arr, Clock, Context, Effect, Layer } from "effect";
import {
  ComposeNotFound,
  ComposeSending,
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
    id: ComposeDraftId,
    options: SendOptions
  ) => Effect.Effect<
    SendAccepted,
    | ComposeNotFound
    | ComposeSending
    | RecipientsMissing
    | SenderMailboxMissing
    | MailboxNeedsReconnect
    | InvalidSendTime
    | ProviderError
  >;
}

export class Compose extends Context.Tag("@avazal/ai/Compose")<
  Compose,
  ComposeShape
>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));
const newComposeId = makeBrandedId(ComposeDraftId, "mcmp");

const found = <A>(value: A | undefined) =>
  value === undefined
    ? Effect.fail(new ComposeNotFound())
    : Effect.succeed(value);

const byOrganization = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  actor: Session
) => Effect.annotateLogs(effect, { organizationId: actor.organizationId });

const byCompose = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  actor: Session,
  id: ComposeDraftId
) =>
  Effect.annotateLogs(effect, {
    organizationId: actor.organizationId,
    composeId: id,
  });

const make = Effect.gen(function* () {
  const store = yield* ComposeStore;
  const outbox = yield* Outbox;
  const signatures = yield* MailSignatures;

  const list = Effect.fn("Compose.list")(
    (actor: Session) => store.list(actor),
    byOrganization
  );

  const create = Effect.fn("Compose.create")(function* (
    actor: Session,
    { accountId, ...fields }: ComposeCreate
  ) {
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
  }, byOrganization);

  const get = Effect.fn("Compose.get")(
    (actor: Session, id: ComposeDraftId) =>
      Effect.flatMap(store.find(actor, id), found),
    byCompose
  );

  const save = Effect.fn("Compose.save")(function* (
    actor: Session,
    id: ComposeDraftId,
    fields: ComposeFields
  ) {
    return yield* found(yield* store.save(actor, id, fields, yield* now));
  }, byCompose);

  const send = Effect.fn("Compose.send")(function* (
    actor: Session,
    id: ComposeDraftId,
    { sendAt }: SendOptions
  ) {
    const draft = yield* found(yield* store.find(actor, id));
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
    return yield* outbox
      .enqueue(actor, {
        accountId: sender.id,
        email,
        source: "compose",
        sourceId: id,
        ...(sendAt === undefined ? {} : { sendAt }),
        attach: (outboxId) => store.attachOutbox(actor, { id, outboxId }),
      })
      .pipe(Effect.catchTag("SourceBusy", () => new ComposeSending()));
  }, byCompose);

  const remove = Effect.fn("Compose.remove")(function* (
    actor: Session,
    id: ComposeDraftId
  ) {
    if (!(yield* store.remove(actor, id))) {
      return yield* new ComposeNotFound();
    }
  }, byCompose);

  return Compose.of({ list, create, get, save, send, remove });
});

export const ComposeLive = Layer.effect(Compose, make);
