import { HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  RateLimited,
  ReconnectRequired,
  ServerUnreachable,
} from "../errors";
import { ChatWorkspaceId, ConversationId } from "../chat/ids";
import { FileFilter, FileSort } from "../chat/surfaces";
import {
  AttachmentsTooLarge,
  AttachmentUploadRequest,
} from "../mail/content/attachment";
import { FeatureOff } from "../workspace-features";
import { AgentAuthentication } from "./agent-authentication";
import { PublicId } from "./ids";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";

const Base64 = Schema.Uint8ArrayFromBase64.annotations({
  description: "The file's bytes, base64 encoded.",
});

export const PublicFile = Schema.Struct({
  ...ItemFields,
  name: Schema.NullOr(Schema.String),
  contentType: Schema.NullOr(Schema.String),
  size: Schema.NullOr(Schema.Int),
  conversation: Schema.NullOr(Schema.String),
  message: Schema.NullOr(Schema.String),
  sharedBy: Schema.NullOr(Schema.String),
  sharedAt: Schema.NullOr(Schema.Date),
}).annotations({
  identifier: "PublicFile",
  description:
    "A file shared in chat (chcv_…/<file id>), a received email attachment (mmsg_…#<index>) or an upload to attach (att_…).",
});
export type PublicFile = typeof PublicFile.Type;

export const PublicFileContent = Schema.Struct({
  ...PublicFile.fields,
  data: Schema.optional(Base64).annotations({
    description: "Only email attachments carry their bytes.",
  }),
}).annotations({ identifier: "PublicFileContent" });
export type PublicFileContent = typeof PublicFileContent.Type;

const FileRef = Schema.Struct({ id: PublicId });

export class PublicFilesApi extends HttpApiGroup.make("files")
  .add(
    rpcList("files", "list", {
      scope: "messages:read",
      risk: "read",
      summary: "List shared files",
      description:
        "Files shared in a workspace, or in one channel or DM when conversation is set: images, PDFs, documents, snippets, canvases and lists. kind narrows by type, query matches names, sort is recent (default), name or size. Pass account or conversation; account comes from accounts_list.",
      item: PublicFile,
      filters: {
        account: Schema.optional(ChatWorkspaceId),
        conversation: Schema.optional(ConversationId),
        kind: Schema.optional(FileFilter),
        sort: Schema.optional(FileSort),
        query: Schema.optional(Schema.String),
      },
    })
  )
  .add(
    rpc("files", "get", {
      scope: "messages:read",
      risk: "read",
      summary: "Read a file",
      resource: "files",
      description:
        "A chat file's details and link, or a received email attachment with its bytes. id is chcv_…/<file id> from files_list, or <email id>#<index>, the email's id from messages_get and the attachment's position in it, starting at 0.",
    })
      .setPayload(FileRef)
      .addSuccess(PublicFileContent)
      .addError(HttpApiError.NotFound)
      .addError(ReconnectRequired)
      .addError(RateLimited)
      .addError(ServerUnreachable)
      .addError(FeatureOff)
  )
  .add(
    rpc("files", "create", {
      scope: "messages:write",
      risk: "inApp",
      summary: "Upload a file to attach",
      description:
        "Stores a file for an email, at most 25 MB across one message, and returns its att_… id to pass in the attachments of messages_create or messages_update. Nothing is sent.",
    })
      .setPayload(
        Schema.Struct({
          ...AttachmentUploadRequest.omit("size").fields,
          data: Base64,
        })
      )
      .addSuccess(PublicFile)
      .addError(AttachmentsTooLarge)
      .addError(FeatureOff)
  )
  .add(
    rpc("files", "delete", {
      scope: "messages:write",
      risk: "inApp",
      summary: "Delete an uploaded file",
      description:
        "Deletes an upload from files_create that you no longer want to attach. id is its att_… id.",
    }).setPayload(FileRef)
  )
  .middleware(AgentAuthentication) {}
