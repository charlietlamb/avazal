import { encodeBody } from "./mime-body";
import {
  addressList,
  foldHeader,
  singleLine,
  unstructured,
} from "./mime-header";
import type { MessageId, OutgoingEmail } from "./outgoing";

export interface MimeOptions {
  readonly bccHeader?: boolean;
}

const NOT_BOUNDARY = /[^A-Za-z0-9]+/g;

const rfc5322Date = (date: Date) => date.toUTCString().replace("GMT", "+0000");

const boundaryFor = (messageId: MessageId) =>
  `=_avz_${messageId.slice(1, -1).replace(NOT_BOUNDARY, "_")}`;

const part = (contentType: string, content: string) => {
  const body = encodeBody(content);
  return [
    `Content-Type: ${contentType}; charset=UTF-8`,
    `Content-Transfer-Encoding: ${body.encoding}`,
    "",
    body.text,
  ];
};

const bodyLines = (email: OutgoingEmail) => {
  if (email.body.html === undefined) {
    return part("text/plain", email.body.text);
  }
  const boundary = boundaryFor(email.messageId);
  return [
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    ...part("text/plain", email.body.text),
    `--${boundary}`,
    ...part("text/html", email.body.html),
    `--${boundary}--`,
  ];
};

const optional = (name: string, value: string | undefined) =>
  value === undefined || value.trim() === ""
    ? []
    : [foldHeader(name, singleLine(value))];

export const encodeMime = (
  email: OutgoingEmail,
  date: Date,
  options: MimeOptions = {}
) =>
  [
    foldHeader("From", addressList([email.from])),
    foldHeader("To", addressList(email.to)),
    ...optional("Cc", addressList(email.cc)),
    ...(options.bccHeader ? optional("Bcc", addressList(email.bcc)) : []),
    foldHeader("Subject", unstructured(email.subject)),
    `Date: ${rfc5322Date(date)}`,
    `Message-ID: ${email.messageId}`,
    ...optional("In-Reply-To", email.threading?.inReplyTo),
    ...optional("References", email.threading?.references?.join(" ")),
    "MIME-Version: 1.0",
    ...bodyLines(email),
  ].join("\r\n");
