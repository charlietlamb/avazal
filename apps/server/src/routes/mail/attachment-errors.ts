import type {
  AttachmentsOverLimit,
  AttachmentUnavailable,
  ForeignAttachment,
} from "@avazal/mail/attachment-domain";
import {
  AttachmentsTooLarge,
  InvalidAttachment,
} from "@avazal/schema/attachment";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const attachmentsTooLarge = ({ size, limit }: AttachmentsOverLimit) =>
  Effect.fail(new AttachmentsTooLarge({ size, limit }));

export const attachmentUnavailable = ({ filename }: AttachmentUnavailable) =>
  Effect.fail(new InvalidAttachment({ filename }));

export const foreignAttachment = (_: ForeignAttachment) =>
  Effect.fail(new HttpApiError.NotFound());
