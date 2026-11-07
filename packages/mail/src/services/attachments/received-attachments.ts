import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option } from "effect";
import {
  MailProvider,
  type ProviderAttachment,
  type ProviderError,
} from "../../ports/mail-provider";
import { MailStore } from "../../repositories/mail-store";
import { OutboxRepository } from "../../repositories/outbox/outbox";
import { AttachmentStore } from "./attachment-store";

export interface ReceivedAttachmentsShape {
  readonly download: (
    actor: Session,
    messageId: string,
    index: number
  ) => Effect.Effect<Option.Option<ProviderAttachment>, ProviderError>;
}

export class ReceivedAttachments extends Context.Tag(
  "@avazal/mail/ReceivedAttachments"
)<ReceivedAttachments, ReceivedAttachmentsShape>() {}

const make = Effect.gen(function* () {
  const mail = yield* MailStore;
  const outbox = yield* OutboxRepository;
  const store = yield* AttachmentStore;
  const provider = yield* MailProvider;

  const fromOutbox = (
    actor: Session,
    providerMessageId: string,
    index: number
  ) =>
    Effect.gen(function* () {
      const sent = yield* outbox.findSent(actor, providerMessageId);
      const attachment = Option.flatMapNullable(
        sent,
        (entry) => entry.message.attachments[index]
      );
      if (Option.isNone(attachment)) {
        return Option.none<ProviderAttachment>();
      }
      const { filename, contentType, key } = attachment.value;
      return yield* store.get(key).pipe(
        Effect.map((bytes) => Option.some({ filename, contentType, bytes })),
        Effect.catchTag("AttachmentMissing", () => Effect.succeedNone)
      );
    });

  const download = Effect.fn("ReceivedAttachments.download")(
    function* (actor: Session, messageId: string, index: number) {
      const ref = yield* mail.messageRef(actor, messageId);
      if (Option.isNone(ref)) {
        return Option.none<ProviderAttachment>();
      }
      const { accountId, providerMessageId } = ref.value;
      const stored = yield* fromOutbox(actor, providerMessageId, index);
      if (Option.isSome(stored)) {
        return stored;
      }
      return yield* provider
        .mailbox(accountId, "realtime")
        .fetchAttachment(providerMessageId, index);
    },
    (effect, actor, messageId, index) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        messageId,
        index,
      })
  );

  return ReceivedAttachments.of({ download });
});

export const ReceivedAttachmentsLive = Layer.effect(ReceivedAttachments, make);
