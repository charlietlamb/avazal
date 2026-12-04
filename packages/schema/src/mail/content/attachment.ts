import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { PrefixedId } from "../../ids/prefixed-id";

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = 1024 * BYTES_PER_KB;
const KEY_PATTERN = /^org\/[^/\s]+\/att_[0-9a-z]+$/;
const CONTENT_TYPE_PATTERN = /^[\w.+-]+\/[\w.+-]+$/;

export const BASE64_LINE = 76;
export const MESSAGE_LIMIT_BYTES = 25 * BYTES_PER_MB;

export const AttachmentId = PrefixedId(
  "att_",
  "AttachmentId",
  "Email attachment"
);
export type AttachmentId = typeof AttachmentId.Type;

export const AttachmentKey = Schema.String.pipe(
  Schema.pattern(KEY_PATTERN, {
    message: () => "Expected org/<organizationId>/att_<id>",
  }),
  Schema.brand("AttachmentKey")
);
export type AttachmentKey = typeof AttachmentKey.Type;

const ContentType = Schema.String.pipe(
  Schema.pattern(CONTENT_TYPE_PATTERN, {
    message: () => "Expected type/subtype",
  })
);

const Filename = Schema.Trim.pipe(
  Schema.nonEmptyString(),
  Schema.maxLength(255)
);
const Size = Schema.Int.pipe(Schema.nonNegative());

export const Attachment = Schema.Struct({
  key: AttachmentKey,
  filename: Filename,
  contentType: ContentType,
  size: Size,
}).annotations({
  identifier: "MailAttachment",
  description: "An uploaded file to attach to an email, by its storage key.",
});
export type Attachment = typeof Attachment.Type;

export const ReceivedAttachment = Schema.Struct({
  filename: Schema.String,
  contentType: Schema.String,
  size: Size,
});
export type ReceivedAttachment = typeof ReceivedAttachment.Type;

export const AttachmentUploadRequest = Schema.Struct({
  filename: Filename,
  contentType: ContentType,
  size: Size,
});
export type AttachmentUploadRequest = typeof AttachmentUploadRequest.Type;

export const AttachmentUpload = Schema.Struct({
  attachment: Attachment,
  url: Schema.String,
  headers: Schema.Record({ key: Schema.String, value: Schema.String }),
});
export type AttachmentUpload = typeof AttachmentUpload.Type;

const organizationPrefix = (organizationId: string) => `org/${organizationId}/`;

export const attachmentKey = (organizationId: string, id: AttachmentId) =>
  AttachmentKey.make(`${organizationPrefix(organizationId)}${id}`);

export const belongsTo = (organizationId: string, key: AttachmentKey) =>
  key.startsWith(organizationPrefix(organizationId));

export const encodedSize = (size: number) => {
  const base64 = 4 * Math.ceil(size / 3);
  return base64 + 2 * Math.ceil(base64 / BASE64_LINE);
};

export const encodedTotal = (sizes: readonly number[]) =>
  sizes.reduce((total, size) => total + encodedSize(size), 0);

const rounded = (value: number) =>
  value < 10 ? Math.round(value * 10) / 10 : Math.round(value);

export const formatSize = (bytes: number) => {
  if (bytes < BYTES_PER_KB) {
    return `${bytes} B`;
  }
  return bytes < BYTES_PER_MB
    ? `${rounded(bytes / BYTES_PER_KB)} KB`
    : `${rounded(bytes / BYTES_PER_MB)} MB`;
};

export class AttachmentsTooLarge extends Schema.TaggedError<AttachmentsTooLarge>()(
  "AttachmentsTooLarge",
  {
    message: Schema.optionalWith(Schema.String, {
      default: () => "Attachments are over the 25 MB limit",
    }),
    size: Size,
    limit: Size,
  },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class InvalidAttachment extends Schema.TaggedError<InvalidAttachment>()(
  "InvalidAttachment",
  {
    message: Schema.optionalWith(Schema.String, {
      default: () => "An attachment is missing or did not finish uploading",
    }),
    filename: Schema.String,
  },
  HttpApiSchema.annotations({ status: 422 })
) {}
