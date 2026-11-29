import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../authentication";
import { ChatRejected } from "../chat/api/chat";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../chat/ids";
import { DocumentId, DocumentNotFound, FileNode } from "../documents/documents";
import { WorkItemId } from "./work";

const workPath = Schema.Struct({ id: WorkItemId });
const documentPath = Schema.Struct({ documentId: DocumentId });
const scope = Schema.Struct({ conversationId: ConversationId });

export const WorkDocument = Schema.Union(
  Schema.TaggedStruct("Readable", { node: FileNode }),
  Schema.TaggedStruct("Restricted", { documentId: DocumentId })
);
export type WorkDocument = typeof WorkDocument.Type;

export const DocumentWorkItem = Schema.Struct({
  id: WorkItemId,
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  listId: ExternalId,
  rowId: ExternalId,
  title: Schema.String,
});
export type DocumentWorkItem = typeof DocumentWorkItem.Type;

export class WorkDocumentsApi extends HttpApiGroup.make("workDocuments")
  .add(
    HttpApiEndpoint.get("list", "/v1/work/items/:id/documents")
      .setPath(workPath)
      .setUrlParams(scope)
      .addSuccess(Schema.Array(WorkDocument))
  )
  .add(
    HttpApiEndpoint.post("link", "/v1/work/items/:id/documents")
      .setPath(workPath)
      .setPayload(Schema.Struct({ ...scope.fields, ...documentPath.fields }))
      .addSuccess(WorkDocument)
  )
  .add(
    HttpApiEndpoint.del("unlink", "/v1/work/items/:id/documents/:documentId")
      .setPath(Schema.Struct({ ...workPath.fields, ...documentPath.fields }))
      .setUrlParams(scope)
  )
  .add(
    HttpApiEndpoint.get("backlinks", "/v1/documents/:documentId/work-items")
      .setPath(documentPath)
      .addSuccess(Schema.Array(DocumentWorkItem))
  )
  .addError(HttpApiError.NotFound)
  .addError(HttpApiError.ServiceUnavailable)
  .addError(DocumentNotFound)
  .addError(ChatRejected)
  .middleware(Authentication) {}
