import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import {
  AttachmentId,
  AttachmentsTooLarge,
  AttachmentUpload,
  AttachmentUploadRequest,
} from "./attachment";
import { Authentication } from "./mail";

export class AttachmentsApi extends HttpApiGroup.make("attachments")
  .add(
    HttpApiEndpoint.post("upload", "/v1/mail/attachments")
      .setPayload(AttachmentUploadRequest)
      .addSuccess(AttachmentUpload, { status: 201 })
      .addError(AttachmentsTooLarge)
  )
  .add(
    HttpApiEndpoint.del("remove", "/v1/mail/attachments/:attachmentId")
      .setPath(Schema.Struct({ attachmentId: AttachmentId }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
