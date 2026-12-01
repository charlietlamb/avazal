import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { AttachmentsApi } from "../api/mail/attachments";
import {
  Attachment,
  AttachmentUploadRequest,
} from "../mail/content/attachment";
import { FeatureOff } from "../workspace-features";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpc, rpcFrom } from "./rpc";

const Base64 = Schema.Uint8ArrayFromBase64.annotations({
  description: "The file's bytes, base64 encoded.",
});

const AttachmentUploadInput = Schema.Struct({
  ...AttachmentUploadRequest.omit("size").fields,
  data: Base64,
});

const AttachmentRef = Schema.Struct({
  messageId: Schema.String.annotations({
    description: "The email the attachment is on, from threads_get.",
  }),
  index: Schema.Int.pipe(Schema.nonNegative()),
});

const AttachmentContent = Schema.Struct({
  contentType: Schema.String,
  size: Schema.Int,
  data: Base64,
});

export class PublicAttachmentsApi extends HttpApiGroup.make("attachments")
  .add(
    rpc("attachments", "upload", {
      scope: "mail:write",
      risk: "inApp",
      summary: "Upload a file to attach",
      description:
        "Stores a file for an email, at most 25 MB across one message. Put the returned attachment in the attachments of drafts_create, drafts_update, threads_save_draft or threads_reply. Nothing is sent.",
    })
      .setPayload(AttachmentUploadInput)
      .addSuccess(Attachment)
      .addError(endpointOf(AttachmentsApi, "upload").errorSchema)
      .addError(FeatureOff)
  )
  .add(
    rpc("attachments", "get", {
      scope: "mail:read",
      risk: "read",
      summary: "Download an email attachment",
      description:
        "Returns one attachment of a received or sent email, base64 encoded. messageId is a message's id from threads_get, and index is the attachment's position in that message's attachments, starting at 0. Its filename is in that list too.",
    })
      .setPayload(AttachmentRef)
      .addSuccess(AttachmentContent)
      .addError(endpointOf(AttachmentsApi, "download").errorSchema)
      .addError(FeatureOff)
  )
  .add(
    rpcFrom("attachments", "delete", endpointOf(AttachmentsApi, "remove"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Delete an uploaded file",
      description:
        "Deletes a file from attachments_upload that you no longer want to attach. key is the key of the attachment attachments_upload returned.",
    }).setPayload(Attachment.pick("key"))
  )
  .middleware(AgentAuthentication) {}
