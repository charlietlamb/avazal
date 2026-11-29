import { HttpApiSchema, Multipart } from "@effect/platform";
import { Schema } from "effect";
import { ConversationId, ExternalId } from "../ids";
import { RichText } from "../messages/rich-text";

export const SendMessageRequest = Schema.Struct({
  content: RichText,
  threadRootId: Schema.optional(ExternalId),
  broadcast: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  fileIds: Schema.optionalWith(Schema.Array(ExternalId), {
    default: () => [],
  }),
});
export type SendMessageRequest = typeof SendMessageRequest.Type;

export const RecordSentRequest = Schema.Struct({
  message: Schema.Unknown,
});
export type RecordSentRequest = typeof RecordSentRequest.Type;

export const ScheduleMessageRequest = Schema.Struct({
  ...SendMessageRequest.fields,
  sendAt: Schema.Date,
});
export type ScheduleMessageRequest = typeof ScheduleMessageRequest.Type;

export const ScheduledMessage = Schema.Struct({
  id: ExternalId,
  conversationId: ConversationId,
  threadRootId: Schema.NullOr(ExternalId),
  threadUnknown: Schema.optional(Schema.Boolean),
  sendAt: Schema.Date,
  content: RichText,
});
export type ScheduledMessage = typeof ScheduledMessage.Type;

export const FileUploadRequest = HttpApiSchema.MultipartStream(
  Schema.Struct({
    file: Multipart.SingleFileSchema,
    title: Schema.optional(Schema.String),
    snippetType: Schema.optional(Schema.String),
  })
);

export const FileUploadTargetRequest = Schema.Struct({
  name: Schema.NonEmptyString,
  size: Schema.Int.pipe(Schema.positive()),
});
export type FileUploadTargetRequest = typeof FileUploadTargetRequest.Type;

export const FileUploadTarget = Schema.Struct({
  fileId: ExternalId,
  uploadUrl: Schema.String,
});
export type FileUploadTarget = typeof FileUploadTarget.Type;

export const MessageActionRequest = Schema.Struct({
  actionId: Schema.String,
  blockId: Schema.NullOr(Schema.String),
  value: Schema.NullOr(Schema.String),
});
export type MessageActionRequest = typeof MessageActionRequest.Type;

export const ForwardRequest = Schema.Struct({
  conversationId: ConversationId,
  note: Schema.NullOr(RichText),
});
