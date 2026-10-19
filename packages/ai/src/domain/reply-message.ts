import type { DraftRecipients } from "@avazal/schema/mail-ai";
import type { RecipientMessage } from "./recipients";
import { latestInbound } from "./should-draft";

const REPLY_PREFIX = /^re:/i;

const SIGNATURE_DELIMITER = "\n\n-- \n";

export interface ReplyInput {
  readonly body: string;
  readonly messages: readonly RecipientMessage[];
  readonly providerThreadId: string;
  readonly recipients: DraftRecipients;
  readonly signature: string | null;
  readonly subject: string;
}

const replySubject = (subject: string) =>
  REPLY_PREFIX.test(subject.trim()) ? subject.trim() : `Re: ${subject.trim()}`;

export const withSignature = (body: string, signature: string | null) =>
  signature === null
    ? body.trimEnd()
    : `${body.trimEnd()}${SIGNATURE_DELIMITER}${signature}`;

export const replyMessage = (input: ReplyInput) => {
  const target = latestInbound(input.messages) ?? input.messages.at(-1);
  const messageId = target?.headers["message-id"]?.trim() ?? "";
  const references = [target?.headers.references?.trim() ?? "", messageId]
    .filter((part) => part !== "")
    .join(" ");
  return {
    to: input.recipients.to.join(", "),
    ...(input.recipients.cc.length === 0
      ? {}
      : { cc: input.recipients.cc.join(", ") }),
    subject: replySubject(input.subject),
    text: withSignature(input.body, input.signature),
    providerThreadId: input.providerThreadId,
    ...(messageId === "" ? {} : { inReplyTo: messageId }),
    ...(references === "" ? {} : { references }),
  };
};
