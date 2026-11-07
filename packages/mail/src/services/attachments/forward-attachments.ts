import type { Attachment } from "@avazal/schema/mail/content/attachment";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option } from "effect";
import { MailProvider, type ProviderError } from "../../ports/mail-provider";
import { OutboxRepository } from "../../repositories/outbox/outbox";
import { AttachmentStore } from "./attachment-store";

export interface ForwardedMessage {
  readonly accountId: MailAccountId;
  readonly providerMessageId: string;
}

export interface ForwardAttachmentsShape {
  readonly collect: (
    actor: Session,
    message: ForwardedMessage
  ) => Effect.Effect<readonly Attachment[], ProviderError>;
}

export class ForwardAttachments extends Context.Tag(
  "@avazal/mail/ForwardAttachments"
)<ForwardAttachments, ForwardAttachmentsShape>() {}

const CONCURRENCY = 4;

const make = Effect.gen(function* () {
  const store = yield* AttachmentStore;
  const provider = yield* MailProvider;
  const outbox = yield* OutboxRepository;

  const fromProvider = (actor: Session, message: ForwardedMessage) =>
    Effect.flatMap(
      provider
        .mailbox(message.accountId, "realtime")
        .fetchAttachments(message.providerMessageId),
      (files) =>
        Effect.forEach(files, (file) => store.put(actor, file), {
          concurrency: CONCURRENCY,
        })
    );

  const byReference = (actor: Session, attachments: readonly Attachment[]) =>
    Effect.forEach(attachments, (attachment) => store.copy(actor, attachment), {
      concurrency: CONCURRENCY,
    }).pipe(Effect.option);

  const collect = Effect.fn("ForwardAttachments.collect")(
    function* (actor: Session, message: ForwardedMessage) {
      const sent = yield* outbox.findSent(actor, message.providerMessageId);
      if (Option.isSome(sent)) {
        const copied = yield* byReference(
          actor,
          sent.value.message.attachments
        );
        if (Option.isSome(copied)) {
          return copied.value;
        }
        yield* Effect.logInfo(
          "stored attachments gone, fetching from provider"
        );
      }
      return yield* fromProvider(actor, message);
    },
    (effect, actor, message) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        accountId: message.accountId,
      })
  );

  return ForwardAttachments.of({ collect });
});

export const ForwardAttachmentsLive = Layer.effect(ForwardAttachments, make);
