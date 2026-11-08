import type { Attachment } from "@avazal/schema/mail/content/attachment";
import type { Recipient } from "@avazal/schema/mail/sending/recipient";
import type { MessageId, OutgoingEmail } from "../mime/outgoing";
import type { ChosenRecipients, RecipientMessage } from "./reply-recipients";

export interface ReplyInput {
  readonly attachments?: readonly Attachment[];
  readonly body: string;
  readonly from: Recipient;
  readonly messageId: MessageId;
  readonly messages: readonly RecipientMessage[];
  readonly providerThreadId: string;
  readonly recipients: ChosenRecipients;
  readonly signature: string | null;
  readonly subject: string;
}

const REPLY_PREFIX = /^re:/i;
const SIGNATURE_DELIMITER = "\n\n-- \n";
const WHITESPACE = /\s+/;

export const latestInbound = <M extends { readonly fromOwner: boolean }>(
  messages: readonly M[]
) => messages.findLast((message) => !message.fromOwner);

export const withSignature = (body: string, signature: string | null) =>
  signature === null
    ? body.trimEnd()
    : `${body.trimEnd()}${SIGNATURE_DELIMITER}${signature}`;

const replySubject = (subject: string) =>
  REPLY_PREFIX.test(subject.trim()) ? subject.trim() : `Re: ${subject.trim()}`;

const threading = (input: ReplyInput) => {
  const target = latestInbound(input.messages) ?? input.messages.at(-1);
  const inReplyTo = target?.headers["message-id"]?.trim() ?? "";
  const references = [
    ...(target?.headers.references ?? "").split(WHITESPACE),
    inReplyTo,
  ].filter((reference) => reference !== "");
  return {
    providerThreadId: input.providerThreadId,
    ...(inReplyTo === "" ? {} : { inReplyTo }),
    ...(references.length === 0 ? {} : { references }),
  };
};

export const replyMessage = (input: ReplyInput): OutgoingEmail => ({
  from: input.from,
  to: input.recipients.to,
  cc: input.recipients.cc,
  bcc: [],
  subject: replySubject(input.subject),
  body: { text: withSignature(input.body, input.signature) },
  threading: threading(input),
  messageId: input.messageId,
  attachments: input.attachments ?? [],
});
