import { mailScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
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

export const senderEmail = (fromAddress: string) =>
  parseAddress(fromAddress).email;

export const addressTag = (email: string) => `addr:${email.toLowerCase()}`;

export const isAutoSubmitted = (headers: MessageHeaders) => {
  const value = (headers["auto-submitted"] ?? "").trim().toLowerCase();
  return value !== "" && value !== "no";
};

const rfc822Id = (headers: MessageHeaders) => {
  const messageId = (headers["message-id"] ?? "").trim();
  return messageId === "" ? null : messageId;
};

export const MailMessages = sealedTable(mailMessage, {
  scope: ["accountId", mailScope],
  rowId: ["accountId", "providerMessageId"],
  cells: {
    fromAddress: Schema.String,
    toAddress: Schema.String,
    ccAddress: Schema.String,
    headers: MessageHeaders,
    subject: Schema.String,
    snippet: Schema.String,
  },
  search: {
    from: ["subject", "snippet", "fromAddress", "toAddress", "ccAddress"],
    text: (cells) => [
      cells.subject,
      cells.snippet,
      cells.fromAddress,
      cells.toAddress,
      cells.ccAddress,
    ],
    tags: (cells) =>
      [
        ...new Set(
          [cells.fromAddress, cells.toAddress, cells.ccAddress].flatMap(
            (list) => parseAddressList(list).map(({ email }) => email)
          )
        ),
      ].map(addressTag),
  },
  lookups: {
    fromLookup: {
      from: "fromAddress",
      value: (cells) => senderEmail(cells.fromAddress),
    },
    rfc822Lookup: {
      from: "headers",
      value: (cells) => rfc822Id(cells.headers),
    },
  },
});

export const MailThreads = sealedTable(mailThread, {
  scope: ["accountId", mailScope],
  rowId: ["accountId", "providerThreadId"],
  cells: { subject: Schema.String, snippet: Schema.String },
});

export const MailBodies = sealedTable(mailMessageBody, {
  scope: ["accountId", mailScope],
  rowId: ["messageId"],
  cells: {
    sealedText: Schema.String,
    sealedHtml: Schema.NullOr(Schema.String),
    attachments: Schema.Array(StoredFile),
  },
});

export const MailOutbox = sealedTable(mailOutbox, {
  scope: ["accountId", mailScope],
  rowId: ["id"],
  cells: { message: OutgoingEmail, lastError: Schema.NullOr(SendFailure) },
});

export const MailLabels = sealedTable(mailLabel, {
  scope: ["accountId", mailScope],
  rowId: ["accountId", "providerLabelId"],
  cells: { name: Schema.String },
});
