import type { Attachment } from "@avazal/schema/attachment";
import {
  type ParsedAddress,
  parseAddressList,
  Recipient,
} from "@avazal/schema/recipient";
import { type Array as Arr, Option, Schema } from "effect";
import type { MessageId, OutgoingEmail } from "./outgoing";

export interface RecipientMessage {
  readonly ccAddress: string;
  readonly fromAddress: string;
  readonly fromOwner: boolean;
  readonly headers: Readonly<Record<string, string>>;
  readonly toAddress: string;
}

export interface ReplyRecipients {
  readonly cc: readonly Recipient[];
  readonly to: readonly Recipient[];
}

export interface ReplyInput {
  readonly attachments?: readonly Attachment[];
  readonly body: string;
  readonly from: Recipient;
  readonly messageId: MessageId;
  readonly messages: readonly RecipientMessage[];
  readonly providerThreadId: string;
  readonly recipients: {
    readonly cc: readonly Recipient[];
    readonly to: Arr.NonEmptyReadonlyArray<Recipient>;
  };
  readonly signature: string | null;
  readonly subject: string;
}

const REPLY_PREFIX = /^re:/i;
const SIGNATURE_DELIMITER = "\n\n-- \n";
const WHITESPACE = /\s+/;
const toRecipient = Schema.decodeUnknownOption(Recipient);

export const latestInbound = <M extends { readonly fromOwner: boolean }>(
  messages: readonly M[]
) => messages.findLast((message) => !message.fromOwner);

export const withSignature = (body: string, signature: string | null) =>
  signature === null
    ? body.trimEnd()
    : `${body.trimEnd()}${SIGNATURE_DELIMITER}${signature}`;

const distinct = (
  addresses: readonly ParsedAddress[],
  excluded: Set<string>
) => {
  const kept: Recipient[] = [];
  for (const address of addresses) {
    const recipient = toRecipient(address);
    if (Option.isSome(recipient) && !excluded.has(recipient.value.email)) {
      excluded.add(recipient.value.email);
      kept.push(recipient.value);
    }
  }
  return kept;
};

const senderSlot = (message: RecipientMessage) => {
  const replyTo = message.headers["reply-to"]?.trim() ?? "";
  return parseAddressList(replyTo === "" ? message.fromAddress : replyTo);
};

export const replyRecipients = (
  ownerAddresses: readonly string[],
  messages: readonly RecipientMessage[]
): ReplyRecipients => {
  const target = latestInbound(messages) ?? messages.at(-1);
  if (target === undefined) {
    return { to: [], cc: [] };
  }
  const seen = new Set(
    ownerAddresses.map((address) => address.trim().toLowerCase())
  );
  const to = distinct(
    [
      ...(target.fromOwner ? [] : senderSlot(target)),
      ...parseAddressList(target.toAddress),
    ],
    seen
  );
  return { to, cc: distinct(parseAddressList(target.ccAddress), seen) };
};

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
