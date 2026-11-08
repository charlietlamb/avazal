import type { AttachmentRejection } from "@avazal/mail/domain/attachment";
import type { SendRefused, SendUnconfirmed } from "@avazal/mail/domain/errors";
import {
  newMessageId,
  type OutgoingEmail,
  senderDomain,
} from "@avazal/mail/domain/mime/outgoing";
import type {
  InvalidSendTime,
  MailboxNeedsReconnect,
} from "@avazal/mail/domain/outbox/outbox";
import { aliasSender, chooseAlias } from "@avazal/mail/domain/outbox/send-as";
import type { ProviderError } from "@avazal/mail/ports/mail-provider";
import { SendGuard } from "@avazal/mail/ports/send-guard";
import { Outbox } from "@avazal/mail/services/outbox/outbox";
import { SendAs } from "@avazal/mail/services/outbox/send-as";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import {
  type ComposeCreate,
  type ComposeDraft,
  ComposeDraftId,
  type ComposeFields,
} from "@avazal/schema/mail/ai";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type {
  SendAccepted,
  SendOptions,
} from "@avazal/schema/mail/sending/outbox";
import type { ComposeSenders } from "@avazal/schema/mail/sending/send-as";
import type { Session } from "@avazal/schema/principal";
import { Array as Arr, Context, DateTime, Effect, Layer, Option } from "effect";
import {
  ComposeNotFound,
  ComposeSending,
  RecipientsMissing,
  SenderAliasMissing,
  SenderMailboxMissing,
} from "../../domain/compose/compose-errors";
import { composeMessage } from "../../domain/compose/compose-message";
import { ComposeStore } from "../../repositories/compose/compose-store";

export interface ComposePreview {
  readonly accountId: MailAccountId;
  readonly email: OutgoingEmail;
}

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
  readonly preview: (
    actor: Session,
    id: ComposeDraftId
  ) => Effect.Effect<
    ComposePreview,
    | ComposeNotFound
    | RecipientsMissing
    | SenderAliasMissing
    | SenderMailboxMissing
    | ProviderError
  >;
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
    | SenderAliasMissing
    | SenderMailboxMissing
    | MailboxNeedsReconnect
    | InvalidSendTime
    | SendRefused
    | SendUnconfirmed
    | AttachmentRejection
    | ProviderError
  >;
  readonly senders: (
    actor: Session,
    accountId: string | undefined
  ) => Effect.Effect<ComposeSenders, SenderMailboxMissing | ProviderError>;
}

export class Compose extends Context.Tag("@avazal/ai/Compose")<
  Compose,
  ComposeShape
>() {}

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
  const sendAs = yield* SendAs;
  const guard = yield* SendGuard;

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
      now: yield* DateTime.nowAsDate,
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
    return yield* found(
      yield* store.save(actor, id, fields, yield* DateTime.nowAsDate)
    );
  }, byCompose);

  const build = (actor: Session, id: ComposeDraftId) =>
    Effect.gen(function* () {
      const draft = yield* found(yield* store.find(actor, id));
      const { to } = draft;
      if (!Arr.isNonEmptyReadonlyArray(to)) {
        return yield* new RecipientsMissing();
      }
      const sender = yield* store.senderMailbox(actor, draft.accountId);
      if (sender === undefined) {
        return yield* new SenderMailboxMissing();
      }
      const alias = chooseAlias(yield* sendAs.aliases(sender.id), draft.from);
      if (Option.isNone(alias)) {
        return yield* new SenderAliasMissing({ email: draft.from ?? "" });
      }
      const from = aliasSender(alias.value, sender.address.name);
      const email = composeMessage(
        { ...draft, to },
        {
          from,
          messageId: yield* newMessageId(senderDomain(from)),
          signature: alias.value.signature,
        }
      );
      return { accountId: sender.id, email };
    });

  const preview = Effect.fn("Compose.preview")(function* (
    actor: Session,
    id: ComposeDraftId
  ) {
    return yield* build(actor, id);
  }, byCompose);

  const send = Effect.fn("Compose.send")(function* (
    actor: Session,
    id: ComposeDraftId,
    { sendAt, acknowledged, timeZone }: SendOptions
  ) {
    const { accountId, email } = yield* build(actor, id);
    const confirmed = acknowledged ?? [];
    yield* guard.review(actor, {
      accountId,
      email,
      acknowledged: confirmed,
      timeZone,
    });
    return yield* outbox
      .enqueue(actor, {
        accountId,
        acknowledged: confirmed,
        email,
        source: "compose",
        sourceId: id,
        ...(sendAt === undefined ? {} : { sendAt }),
        attach: (outboxId) => store.attachOutbox(actor, { id, outboxId }),
      })
      .pipe(Effect.catchTag("SourceBusy", () => new ComposeSending()));
  }, byCompose);

  const senders = Effect.fn("Compose.senders")(function* (
    actor: Session,
    accountId: string | undefined
  ) {
    const sender = yield* store.senderMailbox(actor, accountId);
    if (sender === undefined) {
      return yield* new SenderMailboxMissing();
    }
    return {
      accountId: sender.id,
      aliases: yield* sendAs.aliases(sender.id),
    };
  }, byOrganization);

  const remove = Effect.fn("Compose.remove")(function* (
    actor: Session,
    id: ComposeDraftId
  ) {
    if (!(yield* store.remove(actor, id))) {
      return yield* new ComposeNotFound();
    }
  }, byCompose);

  return Compose.of({
    list,
    create,
    get,
    save,
    preview,
    send,
    senders,
    remove,
  });
});

export const ComposeLive = Layer.effect(Compose, make);
