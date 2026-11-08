import { makeId } from "@avazal/schema/ids/make-id";
import { Attachment } from "@avazal/schema/mail/content/attachment";
import { Recipient } from "@avazal/schema/mail/sending/recipient";
import { Effect, Schema } from "effect";

const ANGLE_ID = /^<[^\s<>@]+@[^\s<>@]+>$/;

export const MessageId = Schema.String.pipe(
  Schema.pattern(ANGLE_ID, { message: () => "Expected <local@domain>" }),
  Schema.brand("MessageId")
);
export type MessageId = typeof MessageId.Type;

export const OutgoingEmail = Schema.Struct({
  from: Recipient,
  to: Schema.NonEmptyArray(Recipient),
  cc: Schema.Array(Recipient),
  bcc: Schema.Array(Recipient),
  subject: Schema.String,
  body: Schema.Struct({
    text: Schema.String,
    html: Schema.optional(Schema.String),
  }),
  threading: Schema.optional(
    Schema.Struct({
      providerThreadId: Schema.String,
      inReplyTo: Schema.optional(Schema.String),
      references: Schema.optional(Schema.Array(Schema.String)),
    })
  ),
  messageId: MessageId,
  attachments: Schema.Array(Attachment),
});
export type OutgoingEmail = typeof OutgoingEmail.Type;

export interface AttachmentFile extends Attachment {
  readonly bytes: Uint8Array;
}

export interface ResolvedEmail extends Omit<OutgoingEmail, "attachments"> {
  readonly attachments: readonly AttachmentFile[];
}

export const newMessageId = (domain: string) =>
  makeId("mmid").pipe(
    Effect.flatMap((id) => Schema.decode(MessageId)(`<${id}@${domain}>`)),
    Effect.orDie
  );

export const senderDomain = (sender: Recipient) =>
  sender.email.slice(sender.email.lastIndexOf("@") + 1);
