import {
  type Attachment,
  AttachmentKey,
  encodedTotal,
  MESSAGE_LIMIT_BYTES,
} from "@avazal/schema/mail/content/attachment";
import { Option, Schema } from "effect";

export class AttachmentsOverLimit extends Schema.TaggedError<AttachmentsOverLimit>()(
  "AttachmentsOverLimit",
  { size: Schema.Int, limit: Schema.Int }
) {}

export class AttachmentMissing extends Schema.TaggedError<AttachmentMissing>()(
  "AttachmentMissing",
  { key: AttachmentKey }
) {}

export class AttachmentUnavailable extends Schema.TaggedError<AttachmentUnavailable>()(
  "AttachmentUnavailable",
  { filename: Schema.String }
) {}

export class ForeignAttachment extends Schema.TaggedError<ForeignAttachment>()(
  "ForeignAttachment",
  { key: AttachmentKey }
) {}

export class UploadRefused extends Schema.TaggedError<UploadRefused>()(
  "UploadRefused",
  { key: AttachmentKey, reason: Schema.Literal("grant", "uploaded") }
) {}

export type AttachmentRejection = AttachmentsOverLimit | AttachmentUnavailable;

export const overLimit = (
  attachments: readonly Pick<Attachment, "size">[]
): Option.Option<AttachmentsOverLimit> => {
  const size = encodedTotal(attachments.map((attachment) => attachment.size));
  return size > MESSAGE_LIMIT_BYTES
    ? Option.some(
        new AttachmentsOverLimit({ size, limit: MESSAGE_LIMIT_BYTES })
      )
    : Option.none();
};
