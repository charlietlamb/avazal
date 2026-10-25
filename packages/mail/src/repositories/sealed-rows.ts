import { indexTerms, lookupHash } from "@avazal/crypto/blind-index";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import {
  nullable,
  sealedJson,
  sealedRow,
  sealedText,
} from "@avazal/crypto/sealed-column";
import {
  mailLabel,
  mailMessage,
  mailMessageBody,
  mailOutbox,
  mailThread,
} from "@avazal/db/schema";
import { SendFailure } from "@avazal/schema/outbox";
import { parseAddress, parseAddressList } from "@avazal/schema/recipient";
import { Schema } from "effect";
import { OutgoingEmail } from "../domain/outgoing";

export const MessageHeaders = Schema.Record({
  key: Schema.String,
  value: Schema.String,
});
export type MessageHeaders = typeof MessageHeaders.Type;

export const StoredFile = Schema.Struct({
  contentType: Schema.String,
  filename: Schema.String,
  size: Schema.Number,
});

export const messageCells = sealedRow(mailMessage, {
  fromAddress: sealedText,
  toAddress: sealedText,
  ccAddress: sealedText,
  headers: sealedJson(MessageHeaders),
  subject: sealedText,
  snippet: sealedText,
});

export const threadCells = sealedRow(mailThread, {
  subject: sealedText,
  snippet: sealedText,
});

export const bodyCells = sealedRow(mailMessageBody, {
  sealedText,
  sealedHtml: nullable(sealedText),
  attachments: sealedJson(Schema.Array(StoredFile)),
});

export const outboxCells = sealedRow(mailOutbox, {
  message: sealedJson(OutgoingEmail),
  lastError: nullable(sealedJson(SendFailure)),
});

export const labelCells = sealedRow(mailLabel, {
  name: sealedText,
});

export const messageRowId = (row: {
  readonly accountId: string;
  readonly providerMessageId: string;
}) => `${row.accountId}/${row.providerMessageId}`;

export const threadRowId = (row: {
  readonly accountId: string;
  readonly providerThreadId: string;
}) => `${row.accountId}/${row.providerThreadId}`;

export const labelRowId = (row: {
  readonly accountId: string;
  readonly providerLabelId: string;
}) => `${row.accountId}/${row.providerLabelId}`;

export const senderEmail = (fromAddress: string) =>
  parseAddress(fromAddress).email;

export const addressTag = (email: string) => `addr:${email.toLowerCase()}`;

export const rfc822Lookup = (keys: ScopeKeys, messageId: string) =>
  lookupHash(keys, messageId.trim());

const isAutoSubmitted = (headers: MessageHeaders) => {
  const value = (headers["auto-submitted"] ?? "").trim().toLowerCase();
  return value !== "" && value !== "no";
};

export interface IndexedMessage {
  readonly ccAddress: string;
  readonly fromAddress: string;
  readonly headers: MessageHeaders;
  readonly snippet: string;
  readonly subject: string;
  readonly toAddress: string;
}

export const messageIndex = (keys: ScopeKeys, message: IndexedMessage) => {
  const addresses = [
    message.fromAddress,
    message.toAddress,
    message.ccAddress,
  ].flatMap((list) => parseAddressList(list).map(({ email }) => email));
  const messageId = (message.headers["message-id"] ?? "").trim();
  return {
    searchTerms: indexTerms(
      keys,
      [
        message.subject,
        message.snippet,
        message.fromAddress,
        message.toAddress,
        message.ccAddress,
      ],
      [...new Set(addresses)].map(addressTag)
    ),
    fromLookup: lookupHash(keys, senderEmail(message.fromAddress)),
    rfc822Lookup: messageId === "" ? null : rfc822Lookup(keys, messageId),
    autoSubmitted: isAutoSubmitted(message.headers),
  };
};

export const sealMessage = (
  keys: ScopeKeys,
  rowId: string,
  message: IndexedMessage
) => ({
  ...messageCells.seal(keys, rowId, message),
  ...messageIndex(keys, message),
});
