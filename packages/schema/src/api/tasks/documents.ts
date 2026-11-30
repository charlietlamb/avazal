import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected } from "../../chat/api/chat";
import { ConversationId } from "../../chat/ids";
import { DocumentId, DocumentNotFound } from "../../documents/documents";
import { WorkItemId } from "../../tasks/work";
import { DocumentWorkItem, WorkDocument } from "../../tasks/work-documents";
import { Authentication } from "../authentication";

const workPath = Schema.Struct({ id: WorkItemId });
const documentPath = Schema.Struct({ documentId: DocumentId });
const scope = Schema.Struct({ conversationId: ConversationId });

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
