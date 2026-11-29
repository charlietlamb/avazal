import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import {
  RateLimited,
  ReconnectRequired,
  ServerUnreachable,
} from "../../errors";
import { FeatureAccess } from "../../workspace-features";
import {
  AttachmentId,
  AttachmentsTooLarge,
  AttachmentUpload,
  AttachmentUploadRequest,
} from "../content/attachment";

const DownloadPath = Schema.Struct({
  messageId: Schema.String,
  index: Schema.NumberFromString.pipe(Schema.int(), Schema.nonNegative()),
});

export const ATTACHMENT_CONTENT_PATH =
  "/v1/mail/attachments/:attachmentId/content";

export const attachmentContentPath = (id: AttachmentId) =>
  ATTACHMENT_CONTENT_PATH.replace(":attachmentId", id);

export class AttachmentsApi extends HttpApiGroup.make("attachments")
  .add(
    HttpApiEndpoint.post("upload", "/v1/mail/attachments")
      .setPayload(AttachmentUploadRequest)
      .addSuccess(AttachmentUpload, { status: 201 })
      .addError(AttachmentsTooLarge)
  )
  .add(
    HttpApiEndpoint.put("content", ATTACHMENT_CONTENT_PATH)
      .setPath(Schema.Struct({ attachmentId: AttachmentId }))
      .setUrlParams(Schema.Struct({ grant: Schema.String }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(AttachmentsTooLarge)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.del("remove", "/v1/mail/attachments/:attachmentId")
      .setPath(Schema.Struct({ attachmentId: AttachmentId }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "download",
      "/v1/mail/messages/:messageId/attachments/:index"
    )
      .setPath(DownloadPath)
      .addError(HttpApiError.NotFound)
      .addError(ReconnectRequired)
      .addError(RateLimited)
      .addError(ServerUnreachable)
  )
  .middleware(FeatureAccess("gmail")) {}
