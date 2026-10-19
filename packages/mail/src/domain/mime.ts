import { attachmentPart } from "./mime-attachment";
import { encodeBody } from "./mime-body";
import {
  addressList,
  foldHeader,
  singleLine,
  unstructured,
} from "./mime-header";
import type { MessageId, ResolvedEmail } from "./outgoing";

export interface MimeOptions {
  readonly bccHeader?: boolean;
}

const NOT_BOUNDARY = /[^A-Za-z0-9]+/g;

const rfc5322Date = (date: Date) => date.toUTCString().replace("GMT", "+0000");

const boundaryFor = (messageId: MessageId, prefix: "" | "mixed_") =>
  `=_avz_${prefix}${messageId.slice(1, -1).replace(NOT_BOUNDARY, "_")}`;

const multipart = (
  subtype: "alternative" | "mixed",
  boundary: string,
  parts: readonly (readonly string[])[]
) => [
  `Content-Type: multipart/${subtype}; boundary="${boundary}"`,
  "",
  ...parts.flatMap((lines) => [`--${boundary}`, ...lines]),
  `--${boundary}--`,
];

const textPart = (contentType: string, content: string) => {
  const body = encodeBody(content);
  return [
    `Content-Type: ${contentType}; charset=UTF-8`,
    `Content-Transfer-Encoding: ${body.encoding}`,
    "",
    body.text,
  ];
};

const bodyLines = (email: ResolvedEmail) =>
  email.body.html === undefined
    ? textPart("text/plain", email.body.text)
    : multipart("alternative", boundaryFor(email.messageId, ""), [
        textPart("text/plain", email.body.text),
        textPart("text/html", email.body.html),
      ]);

const contentLines = (email: ResolvedEmail) =>
  email.attachments.length === 0
    ? bodyLines(email)
    : multipart("mixed", boundaryFor(email.messageId, "mixed_"), [
        bodyLines(email),
        ...email.attachments.map(attachmentPart),
      ]);

const optional = (name: string, value: string | undefined) =>
  value === undefined || value.trim() === ""
    ? []
    : [foldHeader(name, singleLine(value))];

export const encodeMime = (
  email: ResolvedEmail,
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
    ...contentLines(email),
  ].join("\r\n");
