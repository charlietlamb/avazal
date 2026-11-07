import type {
  MessageId,
  OutgoingEmail,
} from "@avazal/mail/domain/mime/outgoing";
import { withSignature } from "@avazal/mail/domain/replies/reply";
import type { ComposeFields } from "@avazal/schema/mail/ai";
import type { Recipient } from "@avazal/schema/mail/sending/recipient";
import type { Array as Arr } from "effect";

export interface AddressedCompose extends Omit<ComposeFields, "from"> {
  readonly to: Arr.NonEmptyReadonlyArray<Recipient>;
}

export interface ComposeSender {
  readonly from: Recipient;
  readonly messageId: MessageId;
  readonly signature: string | null;
}

export const composeMessage = (
  fields: AddressedCompose,
  sender: ComposeSender
): OutgoingEmail => ({
  from: sender.from,
  to: fields.to,
  cc: fields.cc,
  bcc: fields.bcc,
  subject: fields.subject.trim(),
  body: { text: withSignature(fields.body, sender.signature) },
  messageId: sender.messageId,
  attachments: fields.attachments,
});
